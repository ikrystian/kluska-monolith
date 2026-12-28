import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import CustomProduct from '@/models/CustomProduct';
import { findPackageSizeWithAI, searchFoodByBarcodeWithAI } from '@/lib/openrouter-food';
import { lookupBarcodeInOpenFoodFacts } from '@/lib/openfoodfacts';
import { withPackageServing, type PackageSize } from '@/lib/package-size';
import { clientIp } from '@/lib/request-meta';
import { refuseAiCall } from '@/lib/usage-limits';

/**
 * Scanners can return raw EAN/UPC digits, but QR codes on packaging often
 * carry a GS1 Digital Link URL (…/01/05901234123457/…) or other text —
 * extract the longest 8-14 digit run, which is the GTIN.
 */
function extractBarcode(raw: string): string | null {
    const runs = raw.match(/\d{8,14}/g);
    if (!runs) return null;
    return runs.sort((a, b) => b.length - a.length)[0];
}

/**
 * Net content of a recognised product: from Open Food Facts when it has it,
 * otherwise from the AI. It only sets the default amount, so a failure or a
 * used-up AI allowance never fails the scan — `checked: false` just leaves the
 * lookup for the next one.
 */
async function resolvePackageSize(
    user: Parameters<typeof refuseAiCall>[0],
    ip: string | undefined,
    barcode: string,
    product: { name: string; brand?: string },
    known: PackageSize | null | undefined
): Promise<{ size: PackageSize | null; checked: boolean }> {
    if (known) return { size: known, checked: true };
    if (refuseAiCall(user, ip)) return { size: null, checked: false };
    try {
        return { size: await findPackageSizeWithAI(barcode, product.name, product.brand), checked: true };
    } catch (error) {
        console.error('Package size lookup failed:', error);
        return { size: null, checked: false };
    }
}

/**
 * GET /api/athlete/nutrition/barcode?code=...
 * Resolves a scanned barcode/QR code to a product with nutrition per 100 g.
 * Order: local product cache → Open Food Facts → AI web search.
 * Every hit from an external source is persisted with the barcode, so the
 * next scan of the same product is instant. The package ("opakowanie (250 ml)")
 * is the product's first unit, which the app preselects.
 */
export async function GET(request: NextRequest) {
    try {
        const user = await getRequestUser(request);
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const rawCode = request.nextUrl.searchParams.get('code')?.trim();
        if (!rawCode) {
            return NextResponse.json({ error: 'Code parameter is required' }, { status: 400 });
        }

        const barcode = extractBarcode(rawCode);
        if (!barcode) {
            return NextResponse.json(
                { error: 'Zeskanowany kod nie zawiera kodu kreskowego produktu' },
                { status: 422 }
            );
        }

        await connectToDatabase();

        const ip = clientIp(request.headers);
        const cached = await CustomProduct.findOne({ barcode, source: 'ai' });
        if (cached) {
            // Products cached before images or package sizes were stored: a one-off backfill
            if (!cached.imageUrl || !cached.packageCheckedAt) {
                const offResult = await lookupBarcodeInOpenFoodFacts(barcode);
                if (!cached.imageUrl && offResult?.imageUrl) cached.imageUrl = offResult.imageUrl;
                if (!cached.packageCheckedAt) {
                    const { size, checked } = await resolvePackageSize(user, ip, barcode, cached, offResult?.packageSize);
                    if (size) {
                        const servings = (cached.servings ?? []).map(({ label, grams }) => ({ label, grams }));
                        cached.servings = withPackageServing(servings, size);
                    }
                    if (checked) cached.packageCheckedAt = new Date();
                }
                if (cached.isModified()) await cached.save();
            }
            return NextResponse.json({ product: cached, barcode, origin: 'local' });
        }

        const offResult = await lookupBarcodeInOpenFoodFacts(barcode);
        if (offResult) {
            const { size, checked } = await resolvePackageSize(user, ip, barcode, offResult, offResult.packageSize);
            const product = await CustomProduct.create({
                ...offResult,
                servings: withPackageServing(offResult.servings ?? [], size),
                packageCheckedAt: checked ? new Date() : undefined,
                barcode,
                source: 'ai',
            });
            return NextResponse.json({ product, barcode, origin: 'openfoodfacts' });
        }

        const refused = refuseAiCall(user, ip);
        if (refused) return refused;

        const aiResult = await searchFoodByBarcodeWithAI(barcode);
        if (!aiResult) {
            return NextResponse.json(
                { product: null, barcode, error: 'Nie znaleziono produktu dla tego kodu' },
                { status: 404 }
            );
        }

        const product = await CustomProduct.create({
            ...aiResult,
            servings: withPackageServing(aiResult.servings ?? [], aiResult.packageSize ?? null),
            packageCheckedAt: new Date(),
            barcode,
            source: 'ai',
        });
        return NextResponse.json({ product, barcode, origin: 'ai' });
    } catch (error) {
        console.error('Error resolving barcode:', error);
        return NextResponse.json({ error: 'Failed to resolve barcode' }, { status: 500 });
    }
}
