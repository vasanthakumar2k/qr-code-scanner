#import <React/RCTViewManager.h>
#import <React/RCTComponent.h>
#import <AVFoundation/AVFoundation.h>
#import <UIKit/UIKit.h>

// Camera preview that reports every QR code it sees through `onCode`.
@interface QRScannerCameraView : UIView <AVCaptureMetadataOutputObjectsDelegate>
@property (nonatomic, copy) RCTDirectEventBlock onCode;
@property (nonatomic, assign) BOOL active;
@property (nonatomic, copy) NSString *facing;
@end

@implementation QRScannerCameraView {
  AVCaptureSession *_session;
  AVCaptureVideoPreviewLayer *_preview;
  dispatch_queue_t _queue;
  BOOL _running;
  NSString *_runningFacing;
}

- (instancetype)initWithFrame:(CGRect)frame
{
  if ((self = [super initWithFrame:frame])) {
    _queue = dispatch_queue_create("qr-scanner-studio.session", DISPATCH_QUEUE_SERIAL);
    _facing = @"back";
    self.backgroundColor = UIColor.blackColor;
    self.clipsToBounds = YES;
  }
  return self;
}

- (void)layoutSubviews
{
  [super layoutSubviews];
  _preview.frame = self.bounds;
}

- (void)didSetProps:(NSArray<NSString *> *)changedProps
{
  if (!_active) { [self stop]; return; }
  if (_running && [_runningFacing isEqualToString:_facing]) return;
  [self start];
}

- (void)start
{
  [self stop];
  NSString *facing = _facing ?: @"back";
  dispatch_async(_queue, ^{
    AVCaptureDevicePosition position = [facing isEqualToString:@"front"] ? AVCaptureDevicePositionFront : AVCaptureDevicePositionBack;
    AVCaptureDevice *device = [AVCaptureDevice defaultDeviceWithDeviceType:AVCaptureDeviceTypeBuiltInWideAngleCamera mediaType:AVMediaTypeVideo position:position];
    AVCaptureDeviceInput *input = device ? [AVCaptureDeviceInput deviceInputWithDevice:device error:nil] : nil;
    AVCaptureSession *session = [[AVCaptureSession alloc] init];
    AVCaptureMetadataOutput *output = [[AVCaptureMetadataOutput alloc] init];
    if (!input || ![session canAddInput:input]) return;
    [session addInput:input];
    if (![session canAddOutput:output]) return;
    [session addOutput:output];
    [output setMetadataObjectsDelegate:self queue:dispatch_get_main_queue()];
    if ([output.availableMetadataObjectTypes containsObject:AVMetadataObjectTypeQRCode]) output.metadataObjectTypes = @[AVMetadataObjectTypeQRCode];

    dispatch_async(dispatch_get_main_queue(), ^{
      AVCaptureVideoPreviewLayer *layer = [AVCaptureVideoPreviewLayer layerWithSession:session];
      layer.videoGravity = AVLayerVideoGravityResizeAspectFill;
      layer.frame = self.bounds;
      [self.layer addSublayer:layer];
      self->_preview = layer;
    });
    self->_session = session;
    self->_running = YES;
    self->_runningFacing = facing;
    [session startRunning];
  });
}

- (void)stop
{
  AVCaptureSession *session = _session;
  _session = nil;
  _running = NO;
  _runningFacing = nil;
  [_preview removeFromSuperlayer];
  _preview = nil;
  if (session) dispatch_async(_queue, ^{ [session stopRunning]; });
}

- (void)removeFromSuperview
{
  [self stop];
  [super removeFromSuperview];
}

- (void)captureOutput:(AVCaptureOutput *)output didOutputMetadataObjects:(NSArray<__kindof AVMetadataObject *> *)objects fromConnection:(AVCaptureConnection *)connection
{
  for (AVMetadataObject *object in objects) {
    if ([object isKindOfClass:[AVMetadataMachineReadableCodeObject class]]) {
      NSString *text = ((AVMetadataMachineReadableCodeObject *)object).stringValue;
      if (text.length && _onCode) { _onCode(@{ @"data": text }); return; }
    }
  }
}

@end

@interface QRScannerStudioViewManager : RCTViewManager
@end

@implementation QRScannerStudioViewManager

RCT_EXPORT_MODULE(QRScannerStudioView)

- (UIView *)view { return [[QRScannerCameraView alloc] init]; }

RCT_EXPORT_VIEW_PROPERTY(active, BOOL)
RCT_EXPORT_VIEW_PROPERTY(facing, NSString)
RCT_EXPORT_VIEW_PROPERTY(onCode, RCTDirectEventBlock)

@end
