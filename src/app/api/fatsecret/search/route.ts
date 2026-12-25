import { NextRequest, NextResponse } from 'next/server';
import { searchFatSecretFood, getFatSecretFoodDetails } from '@/lib/fatsecret';
import { getRequestUser } from '@/lib/api-auth';

export async function GET(req: NextRequest) {
    if (!(await getRequestUser(req))) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const searchParams = req.nextUrl.searchParams;
    const query = searchParams.get('query');
    const foodId = searchParams.get('foodId');
    const isAutocomplete = searchParams.get('autocomplete') === 'true';

    if (foodId) {
        try {
            const details = await getFatSecretFoodDetails(foodId);
            return NextResponse.json({ servings: details });
        } catch (error) {
            console.error('Error fetching food details:', error);
            return NextResponse.json({ error: 'Failed to fetch food details' }, { status: 500 });
        }
    }

    if (!query) {
        return NextResponse.json({ error: 'Query parameter is required' }, { status: 400 });
    }

    try {
        if (isAutocomplete) {
            const { getFatSecretAutocomplete } = await import('@/lib/fatsecret');
            const suggestions = await getFatSecretAutocomplete(query);
            return NextResponse.json({ suggestions });
        } else {
            console.log(`[API] Searching for: ${query}`);
            const foods = await searchFatSecretFood(query);
            console.log(`[API] Found ${foods.length} items`);
            return NextResponse.json({ foods });
        }
    } catch (error) {
        console.error('Error searching foods:', error);
        return NextResponse.json({ error: 'Failed to search foods' }, { status: 500 });
    }
}
