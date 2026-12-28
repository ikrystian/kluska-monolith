import { sanitizeServings, type FoodServing } from '@/lib/food-servings';
import { parsePackageSize, type PackageSize } from '@/lib/package-size';

export interface AIFoodResult {
    name: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    unit: string;
    brand?: string;
    /** Product photo (e.g. from Open Food Facts); AI results don't have one. */
    imageUrl?: string;
    /** Household portions with their weight in grams, so the athlete can log "1 sztuka" instead of weighing. */
    servings?: FoodServing[];
    /** Net content of the package; only known for products found by barcode. */
    packageSize?: PackageSize | null;
}

const JSON_FORMAT_RULES = `Zwróć WYŁĄCZNIE poprawny JSON (bez markdown, bez komentarzy) w formacie:
{"products":[{"name":"nazwa po polsku","brand":"marka lub pusty string","calories":liczba,"protein":liczba,"carbs":liczba,"fat":liczba,"unit":"g","servings":[{"label":"sztuka (średnia)","grams":liczba}]}]}
Zasady:
- wartości odżywcze ZAWSZE w przeliczeniu na 100 g produktu (kalorie w kcal, makroskładniki w gramach)
- przykład: twaróg półtłusty o wartości 120 kcal, 17 g białka, 4 g węglowodanów, 4 g tłuszczu na 100 g to {"name":"Twaróg półtłusty","brand":"","calories":120,"protein":17,"carbs":4,"fat":4,"unit":"g","servings":[{"label":"kostka (250 g)","grams":250},{"label":"łyżka","grams":25}]}
- kalorie na 100 g mieszczą się w zakresie 0-900, makroskładniki w zakresie 0-100
- "servings" to typowe miary domowe produktu, od 1 do 5 pozycji, najczęściej używana pierwsza; "grams" to waga JEDNEJ takiej miary w gramach
- "label" to nazwa miary w liczbie pojedynczej, BEZ liczby na początku (użytkownik wybierze ilość osobno), np. "sztuka (średnia)", "kromka", "szklanka", "łyżka", "plasterek", "porcja"
- miary dobieraj do rodzaju produktu: owoce i warzywa "sztuka (mała/średnia/duża)", pieczywo "kromka"/"bułka", jajka "jajko (M)", napoje "szklanka (250 ml)", płatki/ryż/mąka "szklanka"/"łyżka", nabiał "opakowanie"/"kubek", słodycze "kostka"/"batonik", produkt w opakowaniu "porcja (zgodnie z etykietą)"
- w "label" nie podawaj samej wagi (np. "100 g"); jeśli produkt nie ma sensownej miary domowej, zwróć "servings":[]
- liczby jako number, nie string; kropka jako separator dziesiętny; bez wartości null
- pomiń produkty, dla których nie znalazłeś wiarygodnych danych; jeśli brak jakichkolwiek, zwróć {"products":[]}`;

/** Raw text answer of the food model; the web search tool is optional (it is slower and billed per search). */
async function askFoodModel(systemPrompt: string, userContent: string, webSearch = true, signal?: AbortSignal): Promise<string> {
    const apiKey = process.env.OPEN_ROUTER_API_KEY;
    if (!apiKey) {
        throw new Error('Missing OPEN_ROUTER_API_KEY in environment variables.');
    }

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            model: 'deepseek/deepseek-v4.1-flash-1214',
            ...(webSearch ? { tools: [{ type: 'openrouter:web_search', parameters: { search_context_size: 'medium' } }] } : {}),
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userContent },
            ],
        }),
        cache: 'no-store',
        signal,
    });

    if (!response.ok) {
        const text = await response.text();
        console.error(`[OpenRouter] Food search error: ${response.status} - ${text}`);
        throw new Error(`OpenRouter API error: ${response.statusText}`);
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content || '';
}

async function runFoodPrompt(systemPrompt: string, userContent: string): Promise<AIFoodResult[]> {
    const content = await askFoodModel(systemPrompt, userContent);

    // The model may wrap JSON in a markdown code block despite instructions
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
        console.error('[OpenRouter] No JSON found in response:', content);
        return [];
    }

    try {
        const parsed = JSON.parse(jsonMatch[0]);
        const products = Array.isArray(parsed.products) ? parsed.products : [];

        return products
            .filter((p: any) => p && typeof p.name === 'string')
            .map((p: any) => ({
                name: p.name,
                brand: typeof p.brand === 'string' && p.brand.trim() ? p.brand.trim() : undefined,
                calories: Number(p.calories) || 0,
                protein: Number(p.protein) || 0,
                carbs: Number(p.carbs) || 0,
                fat: Number(p.fat) || 0,
                unit: typeof p.unit === 'string' ? p.unit : 'g',
                servings: sanitizeServings(p.servings),
                packageSize: parsePackageSize(p.package?.amount, p.package?.unit),
            }))
            // Sanity check: plausible values per 100g only, so bad AI data never lands in the DB
            .filter((p: AIFoodResult) =>
                p.calories > 0 && p.calories <= 900 &&
                p.protein >= 0 && p.protein <= 100 &&
                p.carbs >= 0 && p.carbs <= 100 &&
                p.fat >= 0 && p.fat <= 100
            );
    } catch (error) {
        console.error('[OpenRouter] Failed to parse food JSON:', error, content);
        return [];
    }
}

/**
 * Searches for food nutrition data by name using OpenRouter (google/gemini-3.8-flash)
 * with the openrouter:web_search server tool. Returns nutrition values per 100g.
 */
export async function searchFoodWithAI(query: string): Promise<AIFoodResult[]> {
    return runFoodPrompt(
        `Jesteś asystentem dietetycznym. Użytkownik poda nazwę produktu spożywczego. Wyszukaj w internecie aktualne wartości odżywcze tego produktu (na 100 g).
${JSON_FORMAT_RULES}
- maksymalnie 5 najbardziej trafnych produktów/wariantów`,
        query
    );
}

/**
 * Identifies a product by its EAN/UPC barcode using AI web search.
 * Returns at most one product (nutrition per 100g).
 */
export async function searchFoodByBarcodeWithAI(barcode: string): Promise<AIFoodResult | null> {
    const results = await runFoodPrompt(
        `Jesteś asystentem dietetycznym. Użytkownik poda kod kreskowy (EAN/UPC) produktu spożywczego. Wyszukaj w internecie, jaki to produkt (np. w bazach kodów kreskowych, Open Food Facts, sklepach internetowych) i podaj jego wartości odżywcze na 100 g.
${JSON_FORMAT_RULES}
- zwróć dokładnie JEDEN produkt, który najlepiej pasuje do tego kodu kreskowego
- w polu "name" podaj pełną nazwę produktu wraz z marką
- dodaj do produktu pole "package" z zawartością netto JEDNEGO opakowania z tym kodem, np. butelka soku 250 ml to "package":{"amount":250,"unit":"ml"}, baton 75 g to "package":{"amount":75,"unit":"g"}; dla wielopaku podaj zawartość jednej sztuki
- "unit" w "package" to "g" albo "ml"; jeśli nie znalazłeś wiarygodnej gramatury, zwróć "package":null
- jeśli nie potrafisz wiarygodnie zidentyfikować produktu po tym kodzie, zwróć {"products":[]}`,
        `Kod kreskowy: ${barcode}`
    );

    return results[0] ?? null;
}

/**
 * Net content of a product that is already identified but has no package size
 * in Open Food Facts. `null` when the model can't find it; throws when the
 * model can't be reached or takes too long, as the athlete is waiting.
 */
export async function findPackageSizeWithAI(barcode: string, name: string, brand?: string): Promise<PackageSize | null> {
    const content = await askFoodModel(
        `Użytkownik poda kod kreskowy i nazwę produktu spożywczego. Wyszukaj w internecie zawartość netto JEDNEGO opakowania z tym kodem (dla wielopaku: jednej sztuki).
Zwróć WYŁĄCZNIE poprawny JSON (bez markdown, bez komentarzy), np. {"amount":250,"unit":"ml"} dla butelki soku 250 ml albo {"amount":75,"unit":"g"} dla batona 75 g.
Zasady:
- "unit" to "g" albo "ml"; "amount" to number
- nie zgaduj; jeśli nie znalazłeś wiarygodnej gramatury, zwróć {"amount":null,"unit":null}`,
        `Kod kreskowy: ${barcode}\nProdukt: ${[brand, name].filter(Boolean).join(' ')}`,
        true,
        AbortSignal.timeout(15_000)
    );

    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    try {
        const parsed = JSON.parse(jsonMatch[0]);
        return parsePackageSize(parsed.amount, parsed.unit);
    } catch {
        return null;
    }
}

const SERVING_RULES = `- "servings" to typowe miary domowe produktu, od 1 do 5 pozycji, najczęściej używana pierwsza; "grams" to waga JEDNEJ takiej miary w gramach
- "label" to nazwa miary w liczbie pojedynczej, BEZ liczby na początku, np. "sztuka (średnia)", "kromka", "szklanka", "łyżka", "plasterek", "porcja"
- miary dobieraj do rodzaju produktu: owoce i warzywa "sztuka (mała/średnia/duża)", pieczywo "kromka"/"bułka", jajka "jajko (M)", napoje "szklanka (250 ml)", płatki/ryż/mąka "szklanka"/"łyżka", nabiał "opakowanie"/"kubek", słodycze "kostka"/"batonik"
- w "label" nie podawaj samej wagi (np. "100 g"); jeśli produkt nie ma sensownej miary domowej, zwróć "servings":[]`;

/**
 * Household portions for products that are already known (no nutrition
 * values needed) — one model call for a whole batch, answered from general
 * knowledge without web search. The result has one entry per input name, in
 * the same order; a product the model returned nothing usable for gets [].
 */
export async function suggestServingsForProducts(names: string[]): Promise<FoodServing[][]> {
    if (names.length === 0) return [];

    const content = await askFoodModel(
        `Jesteś asystentem dietetycznym. Użytkownik poda ponumerowaną listę produktów spożywczych. Dla każdego podaj typowe miary domowe z wagą w gramach.
Zwróć WYŁĄCZNIE poprawny JSON (bez markdown, bez komentarzy) w formacie:
{"items":[{"index":0,"servings":[{"label":"sztuka (średnia)","grams":180}]}]}
Zasady:
- "index" to numer produktu z listy; zwróć wpis dla każdego produktu
${SERVING_RULES}
- liczby jako number, kropka jako separator dziesiętny`,
        names.map((name, index) => `${index}. ${name}`).join('\n'),
        false
    );

    const result: FoodServing[][] = names.map(() => []);
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return result;

    try {
        const items = JSON.parse(jsonMatch[0]).items;
        for (const item of Array.isArray(items) ? items : []) {
            const index = Number(item?.index);
            if (Number.isInteger(index) && index >= 0 && index < names.length) {
                result[index] = sanitizeServings(item.servings);
            }
        }
    } catch (error) {
        console.error('[OpenRouter] Failed to parse servings JSON:', error, content);
    }
    return result;
}
