import CoreBluetooth
import Foundation

/// Scans for peers advertising the service and connects to them as a GATT client.
final class CentralRole: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
    private static let maxLinks = 6
    /// After JS drops a link (usually a duplicate), leave that peer alone for a while.
    private static let blockAfterDrop: TimeInterval = 5 * 60

    private final class Link {
        let peripheral: CBPeripheral
        var characteristic: CBCharacteristic?
        var isOpen = false
        let queue = LinkQueue()

        init(peripheral: CBPeripheral) {
            self.peripheral = peripheral
        }
    }

    private let queue: DispatchQueue
    private weak var listener: MeshTransportListener?
    private let serviceUuid: CBUUID
    private let characteristicUuid: CBUUID
    private var manager: CBCentralManager!
    private var links: [String: Link] = [:]
    private var blockedUntil: [UUID: Date] = [:]

    var state: CBManagerState { manager.state }

    init(queue: DispatchQueue, listener: MeshTransportListener, serviceUuid: CBUUID, characteristicUuid: CBUUID) {
        self.queue = queue
        self.listener = listener
        self.serviceUuid = serviceUuid
        self.characteristicUuid = characteristicUuid
        super.init()
        manager = CBCentralManager(delegate: self, queue: queue)
    }

    func stop(reason: String) {
        if manager.state == .poweredOn { manager.stopScan() }
        for linkId in Array(links.keys) { close(linkId: linkId, reason: reason) }
    }

    func send(linkId: String, write: PendingWrite) -> Bool {
        guard let link = links[linkId], link.isOpen else { return false }
        link.queue.enqueue(write)
        pump(link)
        return true
    }

    func disconnect(linkId: String) {
        guard let link = links[linkId] else { return }
        blockedUntil[link.peripheral.identifier] = Date().addingTimeInterval(Self.blockAfterDrop)
        close(linkId: linkId, reason: "disconnected by app")
    }

    private func linkId(for peripheral: CBPeripheral) -> String {
        BleMeshManager.centralPrefix + peripheral.identifier.uuidString
    }

    private func close(linkId: String, reason: String) {
        guard let link = links.removeValue(forKey: linkId) else { return }
        link.queue.failAll("link closed: \(reason)")
        manager.cancelPeripheralConnection(link.peripheral)
        if link.isOpen { listener?.linkClosed(linkId: linkId, reason: reason) }
    }

    private func pump(_ link: Link) {
        guard let characteristic = link.characteristic, let write = link.queue.next() else { return }
        link.peripheral.writeValue(write.data, for: characteristic, type: .withResponse)
    }

    // MARK: CBCentralManagerDelegate

    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        listener?.stateChanged(describe(central.state))
        if central.state == .poweredOn {
            central.scanForPeripherals(withServices: [serviceUuid], options: nil)
        } else {
            for linkId in Array(links.keys) { close(linkId: linkId, reason: "bluetooth \(describe(central.state))") }
        }
    }

    func centralManager(
        _ central: CBCentralManager,
        didDiscover peripheral: CBPeripheral,
        advertisementData: [String: Any],
        rssi RSSI: NSNumber
    ) {
        let id = linkId(for: peripheral)
        let isBlocked = (blockedUntil[peripheral.identifier] ?? .distantPast) > Date()
        guard !isBlocked, links[id] == nil, links.count < Self.maxLinks else { return }
        links[id] = Link(peripheral: peripheral)
        peripheral.delegate = self
        central.connect(peripheral, options: nil)
    }

    func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        peripheral.discoverServices([serviceUuid])
    }

    func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
        links.removeValue(forKey: linkId(for: peripheral))
    }

    func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
        close(linkId: linkId(for: peripheral), reason: error?.localizedDescription ?? "connection lost")
    }

    // MARK: CBPeripheralDelegate

    func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        guard let service = peripheral.services?.first(where: { $0.uuid == serviceUuid }) else {
            close(linkId: linkId(for: peripheral), reason: "peer does not expose the mesh service")
            return
        }
        peripheral.discoverCharacteristics([characteristicUuid], for: service)
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        let id = linkId(for: peripheral)
        guard
            let link = links[id],
            let characteristic = service.characteristics?.first(where: { $0.uuid == characteristicUuid })
        else {
            close(linkId: id, reason: "peer does not expose the mesh characteristic")
            return
        }
        link.characteristic = characteristic
        peripheral.setNotifyValue(true, for: characteristic)
    }

    func peripheral(
        _ peripheral: CBPeripheral,
        didUpdateNotificationStateFor characteristic: CBCharacteristic,
        error: Error?
    ) {
        let id = linkId(for: peripheral)
        guard let link = links[id] else { return }
        guard error == nil, characteristic.isNotifying else {
            close(linkId: id, reason: error?.localizedDescription ?? "could not subscribe")
            return
        }
        link.isOpen = true
        let maxFrameSize = peripheral.maximumWriteValueLength(for: .withResponse)
        listener?.linkOpened(linkId: id, role: "central", maxFrameSize: maxFrameSize)
    }

    func peripheral(_ peripheral: CBPeripheral, didWriteValueFor characteristic: CBCharacteristic, error: Error?) {
        guard let link = links[linkId(for: peripheral)] else { return }
        link.queue.complete(error?.localizedDescription)
        pump(link)
    }

    func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
        guard error == nil, let data = characteristic.value else { return }
        listener?.frameReceived(linkId: linkId(for: peripheral), data: data)
    }
}
