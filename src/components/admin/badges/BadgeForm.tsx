
'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Copy, ImageIcon, ImageOff, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LocalUploadButton } from '@/components/shared/LocalUploadButton';
import { resolveStoredImageUrl, uploadClientFiles } from '@/lib/upload';
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';

// Define types locally if import from model is problematic, 
// but we will try to mimic the structure.
export type AchievementCategory = 'consistency' | 'performance' | 'social' | 'milestone';
export type AchievementRarity = 'common' | 'rare' | 'epic' | 'legendary';

// `z.coerce.number<number>()`: inputy liczbowe oddają tekst, a typ wejścia zawężamy do number.
const badgeSchema = z.object({
    name: z.string().min(1, 'Name is required'),
    description: z.string().min(1, 'Description is required'),
    iconUrl: z.string().optional(),
    category: z.enum(['consistency', 'performance', 'social', 'milestone']),
    rarity: z.enum(['common', 'rare', 'epic', 'legendary']),
    pointsReward: z.coerce.number<number>().min(0),
    isActive: z.boolean().default(true),
    requirement: z.object({
        type: z.enum(['streak', 'goal_count', 'workout_count', 'points_earned', 'level_reached', 'total_volume', 'personal_record_count', 'streak_days', 'run_distance', 'custom', 'achievement_tier']),
        value: z.coerce.number<number>().min(1),
        comparison: z.enum(['gte', 'lte', 'eq']).default('gte'),
        customField: z.string().optional(),
    }),
});

export type BadgeFormValues = z.infer<typeof badgeSchema>;

const BADGE_ICON_ACCEPT = '.jpg,.jpeg,.png,.webp,.svg,image/jpeg,image/png,image/webp,image/svg+xml';
const ALLOWED_ICON_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']);
const ALLOWED_ICON_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'svg']);

function isAllowedBadgeIconFile(file: File): boolean {
    const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
    if (file.type) {
        return ALLOWED_ICON_MIME_TYPES.has(file.type.toLowerCase()) && (!ext || ALLOWED_ICON_EXTENSIONS.has(ext));
    }
    return ALLOWED_ICON_EXTENSIONS.has(ext);
}

interface BadgeIconUploadFieldProps {
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
    onUploadingChange?: (uploading: boolean) => void;
}

/** Upload control for badge icons accepting JPG, PNG, WebP, or SVG files. */
function BadgeIconUploadField({ value, onChange, disabled = false, onUploadingChange }: BadgeIconUploadFieldProps) {
    const [broken, setBroken] = useState(false);
    const [isUploading, setIsUploading] = useState(false);

    useEffect(() => {
        setBroken(false);
    }, [value]);

    const setUploading = (uploading: boolean) => {
        setIsUploading(uploading);
        onUploadingChange?.(uploading);
    };

    const handleFiles = async (files: File[]) => {
        const file = files[0];
        if (!file) return;

        if (!isAllowedBadgeIconFile(file)) {
            toast.error('Unsupported file format. Upload a JPG, PNG, WebP, or SVG image.');
            return;
        }

        setUploading(true);
        try {
            const [uploaded] = await uploadClientFiles([file]);
            if (uploaded) {
                onChange(uploaded.url);
                toast.success('Badge icon uploaded');
            }
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Failed to upload badge icon');
        } finally {
            setUploading(false);
        }
    };

    const resolvedUrl = resolveStoredImageUrl(value);

    return (
        <div className="flex flex-col sm:flex-row items-start gap-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/40">
                {value && !broken ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={resolvedUrl}
                        alt="Badge icon preview"
                        className="h-full w-full object-contain p-1"
                        onError={() => setBroken(true)}
                    />
                ) : value && broken ? (
                    <ImageOff className="h-6 w-6 text-muted-foreground" />
                ) : (
                    <ImageIcon className="h-6 w-6 text-muted-foreground/60" />
                )}
            </div>

            <div className="w-full flex-1 space-y-2">
                <LocalUploadButton
                    dropzone
                    accept={BADGE_ICON_ACCEPT}
                    disabled={disabled || isUploading}
                    label={isUploading ? 'Uploading...' : value ? 'Replace icon' : 'Upload icon'}
                    onSelect={(files) => {
                        void handleFiles(files);
                    }}
                    onError={() => toast.error('Unsupported file format. Upload a JPG, PNG, WebP, or SVG image.')}
                />
                {value && !disabled && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isUploading}
                        onClick={() => onChange('')}
                    >
                        <Trash2 className="mr-2 h-3.5 w-3.5" />
                        Remove icon
                    </Button>
                )}
            </div>
        </div>
    );
}

type BadgeFormInitialData = BadgeFormValues & {
    _id?: string;
    trackTitle?: string | null;
    tierName?: string | null;
};

/** Składa JSON odznaki z bieżących wartości formularza (także niezapisanych). */
function buildBadgeJson(badge: BadgeFormInitialData, values: z.input<typeof badgeSchema>): string {
    const { requirement } = values;
    return JSON.stringify(
        {
            id: badge._id,
            name: values.name,
            description: values.description,
            iconUrl: values.iconUrl || null,
            category: values.category,
            rarity: values.rarity,
            // Inputy liczbowe oddają tekst, a w JSON-ie mają być liczby.
            pointsReward: Number(values.pointsReward),
            isActive: values.isActive,
            requirement: {
                type: requirement.type,
                value: Number(requirement.value),
                comparison: requirement.comparison,
                ...(requirement.customField ? { customField: requirement.customField } : {}),
            },
            trackTitle: badge.trackTitle ?? null,
            tierName: badge.tierName ?? null,
        },
        null,
        2
    );
}

/** Pole tylko do odczytu z JSON-em odznaki i przyciskiem kopiowania. */
function BadgeJsonField({ json }: { json: string }) {
    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(json);
            toast.success('Badge JSON copied');
        } catch {
            toast.error('Failed to copy. Select the text and copy it manually.');
        }
    };

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
                <Label htmlFor="badge-json">Badge JSON</Label>
                <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
                    <Copy className="mr-2 h-3.5 w-3.5" />
                    Copy
                </Button>
            </div>
            <Textarea
                id="badge-json"
                readOnly
                value={json}
                rows={20}
                spellCheck={false}
                className="font-mono text-xs"
                onFocus={(event) => event.currentTarget.select()}
            />
            <p className="text-sm text-muted-foreground">
                Read-only. Reflects the current form values, including unsaved changes.
            </p>
        </div>
    );
}

interface BadgeFormProps {
    initialData?: BadgeFormInitialData;
    onSubmit: (data: BadgeFormValues) => Promise<void>;
    onCancel: () => void;
    isLoading?: boolean;
}

export function BadgeForm({ initialData, onSubmit, onCancel, isLoading }: BadgeFormProps) {
    const [isUploadingIcon, setIsUploadingIcon] = useState(false);

    // Pola z `.default()` są opcjonalne na wejściu schematu, więc typ wejścia i wyjścia się różnią.
    const form = useForm<z.input<typeof badgeSchema>, unknown, BadgeFormValues>({
        resolver: zodResolver(badgeSchema),
        defaultValues: initialData ? {
            ...initialData,
            // Brakujące pola tekstowe jako pusty tekst, żeby inputy od początku były sterowane.
            iconUrl: initialData.iconUrl ?? '',
            requirement: { ...initialData.requirement, customField: initialData.requirement.customField ?? '' },
        } : {
            name: '',
            description: '',
            iconUrl: '',
            category: 'consistency',
            rarity: 'common',
            pointsReward: 10,
            isActive: true,
            requirement: {
                type: 'workout_count',
                value: 1,
                comparison: 'gte',
                customField: '',
            },
        },
    });

    const isTierBadge = form.watch('requirement.type') === 'achievement_tier';

    const handleSubmit = async (data: BadgeFormValues) => {
        try {
            await onSubmit(data);
        } catch (error) {
            console.error('Form submission error:', error);
            toast.error('Failed to save badge');
        }
    };

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6 bg-card p-6 rounded-lg border">
                <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Name</FormLabel>
                            <FormControl>
                                <Input placeholder="Early Bird" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <FormField
                    control={form.control}
                    name="iconUrl"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Icon (Optional)</FormLabel>
                            <FormControl>
                                <BadgeIconUploadField
                                    value={field.value ?? ''}
                                    onChange={field.onChange}
                                    disabled={isLoading}
                                    onUploadingChange={setIsUploadingIcon}
                                />
                            </FormControl>
                            <FormDescription>
                                Upload a badge icon in JPG, PNG, WebP, or SVG format.
                            </FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Description</FormLabel>
                            <FormControl>
                                <Textarea placeholder="Awarded for logging 5 workouts in a week" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <FormField
                        control={form.control}
                        name="category"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Category</FormLabel>
                                <Select onValueChange={field.onChange} defaultValue={field.value}>
                                    <FormControl>
                                        <SelectTrigger>
                                            <SelectValue placeholder="Select category" />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        <SelectItem value="consistency">Consistency</SelectItem>
                                        <SelectItem value="performance">Performance</SelectItem>
                                        <SelectItem value="social">Social</SelectItem>
                                        <SelectItem value="milestone">Milestone</SelectItem>
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                        )}
                    />

                    <FormField
                        control={form.control}
                        name="rarity"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Rarity</FormLabel>
                                <Select onValueChange={field.onChange} defaultValue={field.value}>
                                    <FormControl>
                                        <SelectTrigger>
                                            <SelectValue placeholder="Select rarity" />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        <SelectItem value="common">Common</SelectItem>
                                        <SelectItem value="rare">Rare</SelectItem>
                                        <SelectItem value="epic">Epic</SelectItem>
                                        <SelectItem value="legendary">Legendary</SelectItem>
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                        )}
                    />

                    <FormField
                        control={form.control}
                        name="pointsReward"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Points Reward</FormLabel>
                                <FormControl>
                                    <Input type="number" min={0} {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </div>

                <div className="space-y-4 border p-4 rounded-md">
                    <h3 className="font-medium">Requirement</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <FormField
                            control={form.control}
                            name="requirement.type"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Type</FormLabel>
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Select type" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            <SelectItem value="streak">Streak</SelectItem>
                                            <SelectItem value="workout_count">Workout Count</SelectItem>
                                            <SelectItem value="goal_count">Goal Count</SelectItem>
                                            <SelectItem value="points_earned">Points Earned</SelectItem>
                                            <SelectItem value="level_reached">Level Reached</SelectItem>
                                            <SelectItem value="total_volume">Total Volume (kg)</SelectItem>
                                            <SelectItem value="personal_record_count">Personal Records</SelectItem>
                                            <SelectItem value="streak_days">Streak (days)</SelectItem>
                                            <SelectItem value="run_distance">Run Distance (km)</SelectItem>
                                            <SelectItem value="custom">Custom</SelectItem>
                                            <SelectItem value="achievement_tier">Za poziom ścieżki osiągnięć</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        {!isTierBadge && (
                            <>
                                <FormField
                                    control={form.control}
                                    name="requirement.comparison"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Comparison</FormLabel>
                                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                                <FormControl>
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Select comparison" />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    <SelectItem value="gte">Greater or Equal (&ge;)</SelectItem>
                                                    <SelectItem value="lte">Less or Equal (&le;)</SelectItem>
                                                    <SelectItem value="eq">Equal (=)</SelectItem>
                                                </SelectContent>
                                            </Select>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <FormField
                                    control={form.control}
                                    name="requirement.value"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Value</FormLabel>
                                            <FormControl>
                                                <Input type="number" min={1} {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </>
                        )}
                    </div>

                    {isTierBadge ? (
                        <p className="text-sm text-muted-foreground">
                            Odznaka nie ma własnego warunku — użytkownik dostaje ją razem z poziomem ścieżki osiągnięć,
                            do którego ją przypniesz w <a href="/admin/achievement-tracks" className="underline">Ścieżkach osiągnięć</a>.
                            Punkty odznaki nie są wtedy przyznawane (nagrodą jest XP poziomu).
                        </p>
                    ) : (
                        <FormField
                            control={form.control}
                            name="requirement.customField"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Custom Field (Optional)</FormLabel>
                                    <FormControl>
                                        <Input placeholder="e.g. specific_exercise_id" {...field} />
                                    </FormControl>
                                    <FormDescription>Only used if type is 'Custom'</FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    )}
                </div>

                <FormField
                    control={form.control}
                    name="isActive"
                    render={({ field }) => (
                        <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                            <FormControl>
                                <Checkbox
                                    checked={field.value}
                                    onCheckedChange={field.onChange}
                                />
                            </FormControl>
                            <div className="space-y-1 leading-none">
                                <FormLabel>
                                    Active
                                </FormLabel>
                                <FormDescription>
                                    This badge will be available to users.
                                </FormDescription>
                            </div>
                        </FormItem>
                    )}
                />

                {initialData && <BadgeJsonField json={buildBadgeJson(initialData, form.watch())} />}

                <div className="flex justify-end gap-4">
                    <Button type="button" variant="outline" onClick={onCancel} disabled={isLoading || isUploadingIcon}>
                        Cancel
                    </Button>
                    <Button type="submit" disabled={isLoading || isUploadingIcon}>
                        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Save Badge
                    </Button>
                </div>
            </form>
        </Form>
    );
}
