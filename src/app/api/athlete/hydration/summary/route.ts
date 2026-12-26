import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { isDiaryDate } from '@/lib/food-diary';
import { WaterEntry } from '@/models/WaterEntry';

/** A year and a day, so a streak can be followed all the way back. */
const MAX_RANGE_DAYS = 366;

// GET /api/athlete/hydration/summary?from=YYYY-MM-DD&to=YYYY-MM-DD
// Drunk millilitres per day (only days with entries), with the goal the day was
// lived with — feeds the chart, the averages and the streak. Single drinks are
// read and written through /api/db/waterEntries.
export async function GET(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const from = request.nextUrl.searchParams.get('from');
    const to = request.nextUrl.searchParams.get('to');
    if (!isDiaryDate(from) || !isDiaryDate(to) || from > to) {
      return NextResponse.json({ error: 'Valid from/to dates (YYYY-MM-DD) are required' }, { status: 400 });
    }
    if ((Date.parse(to) - Date.parse(from)) / 86_400_000 + 1 > MAX_RANGE_DAYS) {
      return NextResponse.json({ error: `Range is limited to ${MAX_RANGE_DAYS} days` }, { status: 400 });
    }

    await connectToDatabase();

    const rows = await WaterEntry.aggregate<{ _id: string; ml: number; goalMl: number | null }>([
      { $match: { ownerId: user.id, date: { $gte: from, $lte: to } } },
      { $sort: { date: 1, at: 1 } },
      { $group: { _id: '$date', ml: { $sum: '$amountMl' }, goalMl: { $last: '$goalMl' } } },
      { $sort: { _id: 1 } },
    ]);

    return NextResponse.json({
      days: rows.map(row => ({ date: row._id, ml: row.ml, ...(row.goalMl ? { goalMl: row.goalMl } : {}) })),
    });
  } catch (error) {
    console.error('Error fetching hydration summary:', error);
    return NextResponse.json({ error: 'Failed to fetch hydration summary' }, { status: 500 });
  }
}
