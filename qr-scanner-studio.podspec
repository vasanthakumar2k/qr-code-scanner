require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "qr-scanner-studio"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = "https://www.npmjs.com/package/qr-scanner-studio"
  s.license      = package["license"]
  s.authors      = { "Vasanthakumar A" => "2002vasanthakumar@gmail.com" }
  s.platforms    = { :ios => "13.4" }
  s.source       = { :git => "https://github.com/vasanthakumar2k/qr-scanner.git", :tag => "v#{s.version}" }
  s.source_files = "ios/**/*.{h,m}"
  s.frameworks   = "AVFoundation", "PhotosUI", "CoreImage"
  s.dependency "React-Core"
end
