
'use client';

import { useMemo } from 'react';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Edit2, Search, Trash2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { resolveStoredImageUrl } from '@/lib/upload';
import { BadgeFormValues } from './BadgeForm';

export const ALL_TRACKS = '__all__';
export const NO_TRACK = '__none__';

// Reusing the type structure roughly, extending with _id
export interface AchievementBadgeDoc extends BadgeFormValues {
    _id: string;
    /** Poziom ścieżki osiągnięć, do którego odznaka jest przypięta. */
    linkedTo?: string | null;
    /** Nazwa ścieżki osiągnięć, do której odznaka jest przypięta. */
    trackTitle?: string | null;
    /** Nazwa poziomu ścieżki, do którego odznaka jest przypięta. */
    tierName?: string | null;
}

function getBadgeTrackTitle(badge: AchievementBadgeDoc): string | null {
    if (badge.trackTitle !== undefined) return badge.trackTitle;
    return badge.linkedTo ? badge.linkedTo.split(' · ')[0] : null;
}

interface BadgeListProps {
    badges: AchievementBadgeDoc[];
    trackFilter: string;
    trackSearch: string;
    onTrackFilterChange: (value: string) => void;
    onTrackSearchChange: (value: string) => void;
    onEdit: (badge: AchievementBadgeDoc) => void;
    onDelete: (id: string) => void;
}

export function BadgeList({
    badges,
    trackFilter,
    trackSearch,
    onTrackFilterChange,
    onTrackSearchChange,
    onEdit,
    onDelete,
}: BadgeListProps) {
    const { trackOptions, unlinkedCount } = useMemo(() => {
        const counts = new Map<string, number>();
        let unlinked = 0;

        for (const badge of badges) {
            const title = getBadgeTrackTitle(badge);
            if (title) {
                counts.set(title, (counts.get(title) ?? 0) + 1);
            } else {
                unlinked += 1;
            }
        }

        const options = Array.from(counts.entries()).sort(([a], [b]) => a.localeCompare(b, 'pl'));
        return { trackOptions: options, unlinkedCount: unlinked };
    }, [badges]);

    const normalizedQuery = trackSearch.trim().toLowerCase();

    const filteredBadges = useMemo(() => {
        return badges.filter((badge) => {
            const trackTitle = getBadgeTrackTitle(badge);
            if (trackFilter === NO_TRACK && trackTitle !== null) return false;
            if (trackFilter !== ALL_TRACKS && trackFilter !== NO_TRACK && trackTitle !== trackFilter) return false;
            if (normalizedQuery) {
                return (trackTitle ?? '').toLowerCase().includes(normalizedQuery);
            }
            return true;
        });
    }, [badges, trackFilter, normalizedQuery]);

    const hasActiveFilter = trackFilter !== ALL_TRACKS || normalizedQuery.length > 0;

    const clearFilters = () => {
        onTrackFilterChange(ALL_TRACKS);
        onTrackSearchChange('');
    };

    if (badges.length === 0) {
        return (
            <div className="text-center py-10 bg-muted/20 rounded-lg border border-dashed">
                <p className="text-muted-foreground">No badges found. Create your first one!</p>
            </div>
        );
    }

    const getRarityColor = (rarity: string) => {
        switch (rarity) {
            case 'common': return 'bg-slate-500 hover:bg-slate-600';
            case 'rare': return 'bg-blue-500 hover:bg-blue-600';
            case 'epic': return 'bg-purple-500 hover:bg-purple-600';
            case 'legendary': return 'bg-orange-500 hover:bg-orange-600';
            default: return 'bg-slate-500';
        }
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                    <div className="relative w-full sm:w-64">
                        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                            value={trackSearch}
                            onChange={(event) => {
                                const value = event.target.value;
                                if (value.trim() && trackFilter !== ALL_TRACKS) {
                                    onTrackFilterChange(ALL_TRACKS);
                                }
                                onTrackSearchChange(value);
                            }}
                            placeholder="Filter by track name..."
                            aria-label="Filter by track name"
                            className="pl-8"
                        />
                    </div>

                    <Select
                        value={trackFilter}
                        onValueChange={(value) => {
                            if (value !== ALL_TRACKS && trackSearch) {
                                onTrackSearchChange('');
                            }
                            onTrackFilterChange(value);
                        }}
                    >
                        <SelectTrigger className="w-full sm:w-60" aria-label="Filter by track">
                            <SelectValue placeholder="All tracks" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={ALL_TRACKS}>
                                All tracks ({badges.length})
                            </SelectItem>
                            <SelectItem value={NO_TRACK}>
                                No track ({unlinkedCount})
                            </SelectItem>
                            {trackOptions.map(([title, count]) => (
                                <SelectItem key={title} value={title}>
                                    {title} ({count})
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    {hasActiveFilter && (
                        <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
                            <X className="mr-1 h-4 w-4" />
                            Clear filter
                        </Button>
                    )}
                </div>

                {hasActiveFilter && (
                    <span className="text-sm text-muted-foreground">
                        Showing {filteredBadges.length} of {badges.length}
                    </span>
                )}
            </div>

            {filteredBadges.length === 0 ? (
                <div className="text-center py-10 bg-muted/20 rounded-lg border border-dashed space-y-3">
                    <p className="text-muted-foreground">No badges match the selected track filter.</p>
                    <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                        Clear filter
                    </Button>
                </div>
            ) : (
                <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Track</TableHead>
                                <TableHead>Category</TableHead>
                                <TableHead>Rarity</TableHead>
                                <TableHead>Points</TableHead>
                                <TableHead>Requirement</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredBadges.map((badge) => {
                                const trackTitle = getBadgeTrackTitle(badge);
                                const iconSrc = resolveStoredImageUrl(badge.iconUrl);

                                return (
                                    <TableRow key={badge._id}>
                                        <TableCell className="font-medium">
                                            <div className="flex items-center gap-2">
                                                <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-xs overflow-hidden shrink-0">
                                                    {iconSrc ? (
                                                        // eslint-disable-next-line @next/next/no-img-element
                                                        <img src={iconSrc} alt={badge.name} className="w-full h-full object-contain" />
                                                    ) : (
                                                        badge.name[0]
                                                    )}
                                                </div>
                                                <div className="flex flex-col">
                                                    <span>{badge.name}</span>
                                                    <span className="text-xs text-muted-foreground line-clamp-1">{badge.description}</span>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-sm">
                                            {trackTitle ? (
                                                <span className="font-medium">{trackTitle}</span>
                                            ) : (
                                                <span className="text-muted-foreground">—</span>
                                            )}
                                        </TableCell>
                                        <TableCell className="capitalize">{badge.category}</TableCell>
                                        <TableCell>
                                            <Badge className={getRarityColor(badge.rarity)}>
                                                {badge.rarity}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>{badge.pointsReward}</TableCell>
                                        <TableCell className="text-sm">
                                            {badge.tierName ? (
                                                <span>Poziom: <span className="font-medium">{badge.tierName}</span></span>
                                            ) : badge.linkedTo ? (
                                                <span>Poziom: <span className="font-medium">{badge.linkedTo}</span></span>
                                            ) : badge.requirement.type === 'achievement_tier' ? (
                                                <span className="text-muted-foreground">Za poziom ścieżki (nieprzypięta)</span>
                                            ) : (
                                                <>
                                                    {badge.requirement.type} {badge.requirement.comparison === 'gte' ? '≥' : badge.requirement.comparison === 'lte' ? '≤' : '='} {badge.requirement.value}
                                                </>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={badge.isActive ? 'default' : 'secondary'}>
                                                {badge.isActive ? 'Active' : 'Inactive'}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-2">
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => onEdit(badge)}
                                                >
                                                    <Edit2 className="h-4 w-4" />
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="text-destructive hover:text-destructive"
                                                    onClick={() => onDelete(badge._id)}
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </div>
            )}
        </div>
    );
}
