Pod::Spec.new do |s|
  s.name           = 'MeshTransport'
  s.version        = '0.1.0'
  s.summary        = 'HumanHaunt BLE mesh byte transport'
  s.description    = 'Bluetooth LE central + peripheral transport moving opaque frames for the HumanHaunt mesh.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '15.1'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'CoreBluetooth'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
