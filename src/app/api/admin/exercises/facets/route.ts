import { NextRequest, NextResponse } from 'next/server';
import { adminErrorResponse, requireAdmin } from '@/lib/admin/guard';
import { getNonVariantExerciseFacets } from '@/lib/exercise-facets';
import { type ExerciseLibraryFilters } from '@/lib/exercise-filters';
import { connectToDatabase } from '@/lib/mongodb';

function parseStringArray(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string' && v.length > 0) : [];
  } catch {
    return [];
  }
}

/**
 * GET /api/admin/exercises/facets
 *
 * Zwraca liczbę niebędących wariantami ćwiczeń dla każdej wartości filtrów
 * (partie mięśniowe, typy, sprzęt, kategorie) przy aktualnym wyszukiwaniu
 * i pozostałych wybranych filtrach.
 */
export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    await connectToDatabase();

    const { searchParams } = new URL(request.url);
    const filters: ExerciseLibraryFilters = {
      search: searchParams.get('search') ?? '',
      muscleGroup: searchParams.get('muscleGroup') ?? 'all',
      type: parseStringArray(searchParams.get('type')),
      equipment: parseStringArray(searchParams.get('equipment')),
      category: parseStringArray(searchParams.get('category')),
      onlyIncomplete: searchParams.get('onlyIncomplete') === '1',
      onlyComplete: searchParams.get('onlyComplete') === '1',
      onlyPublished: searchParams.get('onlyPublished') === '1',
    };

    const facets = await getNonVariantExerciseFacets(filters);
    return NextResponse.json({ data: facets });
  } catch (error) {
    return adminErrorResponse(error, 'GET /api/admin/exercises/facets');
  }
}
