import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Capacitor } from '@capacitor/core';
import { Camera } from '@capacitor/camera';
import { CameraOff, ScanLine } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { t } from '@/i18n';

const SCAN_FORMATS = [
    Html5QrcodeSupportedFormats.EAN_13,
    Html5QrcodeSupportedFormats.EAN_8,
    Html5QrcodeSupportedFormats.UPC_A,
    Html5QrcodeSupportedFormats.UPC_E,
    Html5QrcodeSupportedFormats.CODE_128,
    Html5QrcodeSupportedFormats.QR_CODE,
];

interface BarcodeScannerProps {
    /** Called once with the decoded text of the first detected code. */
    onDetected: (code: string) => void;
    /** Pauses detection (camera keeps running) while the parent resolves a code. */
    paused?: boolean;
}

/** On native, ask the OS for camera access up front; the WebView's getUserMedia needs it granted. */
async function ensureCameraPermission(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return true;
    try {
        const current = await Camera.checkPermissions();
        if (current.camera === 'granted') return true;
        const requested = await Camera.requestPermissions({
            permissions: ['camera'],
        });
        return requested.camera === 'granted';
    } catch (err) {
        console.error('Camera permission request failed:', err);
        // Do not prematurely block if the plugin call had an error; let getUserMedia try
        return true;
    }
}

/**
 * Live camera view that scans EAN/UPC barcodes and QR codes via html5-qrcode.
 * Works in the browser and in the Capacitor WebView (camera permission required).
 */
export function BarcodeScanner({ onDetected, paused = false }: BarcodeScannerProps) {
    const containerId = useRef(`barcode-scanner-${Math.random().toString(36).slice(2)}`);
    const scannerRef = useRef<Html5Qrcode | null>(null);
    const pausedRef = useRef(paused);
    const lastCodeRef = useRef<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [retryKey, setRetryKey] = useState(0);

    pausedRef.current = paused;

    useEffect(() => {
        let cancelled = false;
        const scanner = new Html5Qrcode(containerId.current, {
            formatsToSupport: SCAN_FORMATS,
            verbose: false,
        });
        scannerRef.current = scanner;

        const onScanSuccess = (decodedText: string) => {
            if (pausedRef.current || cancelled) return;
            // The same frame fires repeatedly — only report a code once
            if (lastCodeRef.current === decodedText) return;
            lastCodeRef.current = decodedText;
            onDetected(decodedText);
        };
        const onScanFailure = () => {
            // per-frame "no code found" noise — ignore
        };

        ensureCameraPermission()
            .then(async (granted) => {
                if (!granted) throw new Error('camera-permission-denied');
                if (cancelled) return;

                try {
                    return await scanner.start(
                        { facingMode: 'environment' },
                        { fps: 20, qrbox: { width: 320, height: 240 } },
                        onScanSuccess,
                        onScanFailure
                    );
                } catch (envErr) {
                    if (cancelled) return;
                    console.warn('Environment camera start failed, falling back to default/user camera:', envErr);
                    return await scanner.start(
                        { facingMode: 'user' },
                        { fps: 20, qrbox: { width: 320, height: 240 } },
                        onScanSuccess,
                        onScanFailure
                    );
                }
            })
            .catch((err) => {
                if (cancelled) return;
                console.error('Camera start failed:', err);
                setError(
                    t('Nie udało się uruchomić kamery. Sprawdź, czy aplikacja ma uprawnienia do aparatu.')
                );
            });

        return () => {
            cancelled = true;
            scannerRef.current = null;
            if (scanner.isScanning) {
                scanner
                    .stop()
                    .then(() => scanner.clear())
                    .catch(() => undefined);
            } else {
                scanner.clear();
            }
        };
        // onDetected is intentionally captured once per camera session
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [retryKey]);

    // Allow re-detecting the same product after the parent un-pauses
    useEffect(() => {
        if (!paused) lastCodeRef.current = null;
    }, [paused]);

    if (error) {
        return (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed bg-muted/30 px-4 py-10 text-center">
                <CameraOff className="h-8 w-8 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">{error}</p>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                        setError(null);
                        setRetryKey((key) => key + 1);
                    }}
                >
                    {t('Spróbuj ponownie')}
                </Button>
            </div>
        );
    }

    return (
        <div className="relative overflow-hidden rounded-xl bg-black">
            <div id={containerId.current} className="[&_video]:!w-full [&_video]:object-cover" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <ScanLine className="h-8 w-8 animate-pulse text-white/70" />
            </div>
        </div>
    );
}
