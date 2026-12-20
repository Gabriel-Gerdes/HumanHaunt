package expo.modules.meshtransport

/** A frame waiting to be written to a link, completed with null on success or an error message. */
class PendingWrite(val data: ByteArray, val completion: (String?) -> Unit)

/**
 * One write in flight per link: the next frame is only handed to the radio after the previous
 * write callback fires. This is the transport's flow control.
 */
class LinkQueue {
    private val items = ArrayDeque<PendingWrite>()
    private var inFlight: PendingWrite? = null

    fun enqueue(write: PendingWrite) {
        items.addLast(write)
    }

    /** Takes the next frame if nothing is in flight. */
    fun next(): PendingWrite? {
        if (inFlight != null) return null
        return items.removeFirstOrNull()?.also { inFlight = it }
    }

    fun complete(error: String?) {
        val finished = inFlight ?: return
        inFlight = null
        finished.completion(error)
    }

    fun failAll(reason: String) {
        complete(reason)
        while (items.isNotEmpty()) {
            items.removeFirst().completion(reason)
        }
    }
}
