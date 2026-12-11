#import <React/RCTBridgeModule.h>
#import <React/RCTUtils.h>
#import <AVFoundation/AVFoundation.h>
#import <CoreImage/CoreImage.h>
#import <PhotosUI/PhotosUI.h>
#import <UIKit/UIKit.h>

@interface QRScannerStudio : NSObject <RCTBridgeModule, PHPickerViewControllerDelegate>
@property (nonatomic, copy) RCTPromiseResolveBlock pickResolve;
@property (nonatomic, copy) RCTPromiseRejectBlock pickReject;
@end

@implementation QRScannerStudio

RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup { return YES; }

- (dispatch_queue_t)methodQueue { return dispatch_get_main_queue(); }

// Resolves true when the camera may be used. The app still needs NSCameraUsageDescription in Info.plist.
RCT_EXPORT_METHOD(requestCameraPermission:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  switch ([AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeVideo]) {
    case AVAuthorizationStatusAuthorized:
      resolve(@YES);
      break;
    case AVAuthorizationStatusNotDetermined:
      [AVCaptureDevice requestAccessForMediaType:AVMediaTypeVideo completionHandler:^(BOOL granted) { resolve(@(granted)); }];
      break;
    default:
      resolve(@NO);
  }
}

// Opens the system photo picker (no photo-library permission needed). Resolves a file URL, or null if cancelled.
RCT_EXPORT_METHOD(pickImage:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  if (@available(iOS 14, *)) {
    PHPickerConfiguration *config = [[PHPickerConfiguration alloc] init];
    config.filter = [PHPickerFilter imagesFilter];
    config.selectionLimit = 1;
    PHPickerViewController *picker = [[PHPickerViewController alloc] initWithConfiguration:config];
    picker.delegate = self;
    self.pickResolve = resolve;
    self.pickReject = reject;
    UIViewController *presenter = RCTPresentedViewController();
    if (!presenter) {
      reject(@"SCANNER_UNAVAILABLE", @"No view controller to present the picker.", nil);
      return;
    }
    [presenter presentViewController:picker animated:YES completion:nil];
  } else {
    reject(@"SCANNER_UNAVAILABLE", @"Picking an image needs iOS 14 or newer.", nil);
  }
}

- (void)picker:(PHPickerViewController *)picker didFinishPicking:(NSArray<PHPickerResult *> *)results API_AVAILABLE(ios(14))
{
  RCTPromiseResolveBlock resolve = self.pickResolve;
  self.pickResolve = nil;
  self.pickReject = nil;
  [picker dismissViewControllerAnimated:YES completion:nil];
  if (!resolve) return;
  PHPickerResult *first = results.firstObject;
  if (!first) { resolve([NSNull null]); return; }
  [first.itemProvider loadFileRepresentationForTypeIdentifier:@"public.image" completionHandler:^(NSURL *url, NSError *error) {
    if (!url) { resolve([NSNull null]); return; }
    // The system deletes `url` after this block, so keep a copy.
    NSString *name = [NSString stringWithFormat:@"qr-scan-%@.%@", [[NSUUID UUID] UUIDString], url.pathExtension.length ? url.pathExtension : @"img"];
    NSURL *copy = [NSURL fileURLWithPath:[NSTemporaryDirectory() stringByAppendingPathComponent:name]];
    NSError *copyError = nil;
    [[NSFileManager defaultManager] copyItemAtURL:url toURL:copy error:&copyError];
    resolve(copyError ? [NSNull null] : copy.absoluteString);
  }];
}

// Resolves the QR text, or null when the image has no QR code.
RCT_EXPORT_METHOD(decodeImage:(NSString *)uri resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
  dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
    NSURL *url = [uri hasPrefix:@"/"] ? [NSURL fileURLWithPath:uri] : [NSURL URLWithString:uri];
    NSData *data = url ? [NSData dataWithContentsOfURL:url] : nil;
    UIImage *image = data ? [UIImage imageWithData:data] : nil;
    CIImage *ci = image ? [[CIImage alloc] initWithImage:image] : nil;
    if (!ci) { reject(@"SCAN_INVALID_IMAGE", @"The image could not be read.", nil); return; }
    CIDetector *detector = [CIDetector detectorOfType:CIDetectorTypeQR context:nil options:@{ CIDetectorAccuracy: CIDetectorAccuracyHigh }];
    NSDictionary *opts = @{ CIDetectorImageOrientation: @(1) };
    NSArray<CIFeature *> *features = [detector featuresInImage:ci options:opts];
    if (features.count == 0) { // light-on-dark codes
      CIFilter *invert = [CIFilter filterWithName:@"CIColorInvert"];
      [invert setValue:ci forKey:kCIInputImageKey];
      if (invert.outputImage) features = [detector featuresInImage:invert.outputImage options:opts];
    }
    NSString *text = nil;
    for (CIFeature *f in features) {
      if ([f isKindOfClass:[CIQRCodeFeature class]] && ((CIQRCodeFeature *)f).messageString.length) { text = ((CIQRCodeFeature *)f).messageString; break; }
    }
    resolve(text ?: [NSNull null]);
  });
}

@end
