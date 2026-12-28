'use client';

import { useState, useEffect, useRef } from 'react';
import Image from '@/components/ui/app-image';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Exercise, MuscleGroupName, MuscleGroup } from '@/lib/types';
import { useCollection, useUpdateDoc } from '@/lib/db-hooks';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import { MultiSelect } from '@/components/ui/multi-select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LocalUploadButton } from '@/components/shared/LocalUploadButton';
import { uploadClientFiles } from '@/lib/upload';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  Loader2,
  Dumbbell,
  Repeat,
  Timer,
  Check,
  Upload,
  Sparkles,
  Link,
  X,
  Camera,
  Crop,
} from 'lucide-react';
import { ExerciseFormData, ExerciseFormProps } from './types';
import { SETUP_GROUPS, SETUP_SUGGESTIONS, getSetupValue, isVideoFileUrl } from './setup';
import { ExerciseImageCropDialog } from './ExerciseImageCropDialog';
import { ExerciseFrameCaptureDialog } from './ExerciseFrameCaptureDialog';
import { ExerciseVariantRelationsSection } from './ExerciseVariantFields';

/** Co ile sekund formularz pyta serwer o status generowanej animacji. */
const ANIMATION_POLL_INTERVAL_MS = 10_000;
/** Po tym czasie formularz przestaje czekać na animację. */
const ANIMATION_POLL_TIMEOUT_MS = 15 * 60_000;

const exerciseSchema = z.object({
  name: z.string().min(1, 'Nazwa jest wymagana.'),
  mainMuscleGroups: z.array(z.string()).min(1, 'Przynajmniej jedna główna grupa mięśniowa jest wymagana.'),
  secondaryMuscleGroups: z.array(z.string()).optional(),
  instructions: z.string().optional(),
  bodyPart: z.string().optional(),
  equipment: z.string().optional(),
  category: z.string().optional(),
  mediaUrl: z
    .string()
    .refine(
      (value) => value === '' || /^(https?:\/\/|\/)/.test(value),
      'Nieprawidłowy URL multimediów.',
    )
    .optional(),
  animationUrl: z
    .string()
    .refine(
      (value) => value === '' || /^(https?:\/\/|\/)/.test(value),
      'Nieprawidłowy URL animacji.',
    )
    .optional(),
  type: z.enum(['weight', 'duration', 'reps'], { required_error: "Typ ćwiczenia jest wymagany." }).optional(),
  description: z.string().optional(),
  variantOf: z.string().nullable().optional(),
  published: z.boolean().optional(),
  completed: z.boolean().optional(),
});

interface ExerciseFormExercise {
  id: string;
  name: string;
  mainMuscleGroups?: { name: string }[];
  secondaryMuscleGroups?: { name: string }[];
  muscleGroup?: string;
  instructions?: string;
  description?: string;
  mediaUrl?: string;
  image?: string;
  setup?: { group: string; value: string }[];
  type?: 'weight' | 'duration' | 'reps';
  variantOf?: string | null;
  published?: boolean;
  completed?: boolean;
}

function getDefaultValues(exercise: ExerciseFormExercise | null): ExerciseFormData {
  return {
    name: exercise?.name || '',
    mainMuscleGroups: exercise?.mainMuscleGroups?.map(mg => mg.name) ||
      (exercise?.muscleGroup ? [exercise.muscleGroup] : []),
    secondaryMuscleGroups: exercise?.secondaryMuscleGroups?.map(mg => mg.name) || [],
    description: exercise?.description || '',
    instructions: exercise?.instructions || '',
    bodyPart: getSetupValue(exercise?.setup, SETUP_GROUPS.bodyPart) || '',
    equipment: getSetupValue(exercise?.setup, SETUP_GROUPS.equipment) || '',
    category: getSetupValue(exercise?.setup, SETUP_GROUPS.category) || '',
    mediaUrl: exercise?.mediaUrl || exercise?.image || '',
    animationUrl: getSetupValue(exercise?.setup, SETUP_GROUPS.animation) || '',
    type: exercise?.type || 'weight',
    variantOf: exercise?.variantOf || null,
    published: exercise?.published ?? false,
    completed: exercise?.completed ?? false,
  };
}

interface ExerciseFormDialogProps {
  exercise: ExerciseFormExercise | null;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: ExerciseFormData) => Promise<void>;
  isSubmitting: boolean;
  muscleGroupOptions: { label: string; value: string }[];
  showImageUpload?: boolean;
  /** Generowanie animacji AI (płatne, tylko admin). */
  showAiAnimation?: boolean;
  /** Obrazek AI modelem z panelu admina, od razu zapisywany w edytowanym ćwiczeniu. */
  adminImageGeneration?: boolean;
  /** Wywoływane po zapisaniu wygenerowanego obrazka w ćwiczeniu (odświeża listę). */
  onImageSaved?: () => void;
  /** Powiązanie z wariantami i ćwiczeniem głównym (panel admina). */
  showVariantRelations?: boolean;
  /** Przełączniki „Opublikowane” i „Kompletne” (panel admina). */
  showPublished?: boolean;
}

export function ExerciseFormDialog({
  exercise,
  isOpen,
  onClose,
  onSubmit,
  isSubmitting,
  muscleGroupOptions,
  showImageUpload = true,
  showAiAnimation = false,
  adminImageGeneration = false,
  onImageSaved,
  showVariantRelations = false,
  showPublished = false,
}: ExerciseFormDialogProps) {
  const { toast } = useToast();
  const { updateDoc } = useUpdateDoc();
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string>(
    exercise?.mediaUrl || exercise?.image || ''
  );
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [imageSourceTab, setImageSourceTab] = useState<string>(
    uploadedImageUrl ? 'url' : 'upload'
  );
  const [animationSourceTab, setAnimationSourceTab] = useState<string>('upload');
  const [imageToCrop, setImageToCrop] = useState<File | null>(null);
  const [isLoadingCropImage, setIsLoadingCropImage] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [frameVideoUrl, setFrameVideoUrl] = useState<string | null>(null);
  /** Id ćwiczenia (lub 'new'), dla którego trwa generowanie animacji. */
  const [generatingAnimationFor, setGeneratingAnimationFor] = useState<string | null>(null);
  const animationPollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Klucz ćwiczenia aktualnie otwartego w formularzu — wynik trafia tylko do niego. */
  const openExerciseKeyRef = useRef<string | null>(null);
  openExerciseKeyRef.current = isOpen ? exercise?.id ?? 'new' : null;

  const [selectedVariants, setSelectedVariants] = useState<Exercise[]>([]);
  const initialVariantIdsRef = useRef<string[]>([]);
  const syncedVariantsKeyRef = useRef<string | null>(null);

  const shouldLoadChildVariants = Boolean(
    isOpen && showVariantRelations && exercise?.id && !exercise?.variantOf
  );
  const { data: existingVariants, isLoading: isLoadingVariants } = useCollection<Exercise>(
    shouldLoadChildVariants ? 'exercises' : null,
    exercise?.id ? { variantOf: exercise.id } : undefined,
    { sort: { name: 1, _id: 1 } }
  );

  useEffect(() => () => {
    if (animationPollRef.current) clearTimeout(animationPollRef.current);
  }, []);

  const form = useForm<ExerciseFormData>({
    resolver: zodResolver(exerciseSchema),
    defaultValues: getDefaultValues(exercise),
  });

  useEffect(() => {
    if (isOpen) {
      form.reset(getDefaultValues(exercise));
      setUploadedImageUrl(exercise?.mediaUrl || exercise?.image || '');
      setImageToCrop(null);
      setIsLoadingCropImage(false);
      syncedVariantsKeyRef.current = null;
      if (!exercise?.id || exercise.variantOf) {
        setSelectedVariants([]);
        initialVariantIdsRef.current = [];
      }
    } else {
      syncedVariantsKeyRef.current = null;
    }
  }, [exercise, isOpen, form]);

  useEffect(() => {
    if (!isOpen || !shouldLoadChildVariants || !exercise?.id || !existingVariants) return;
    if (syncedVariantsKeyRef.current === exercise.id) return;
    syncedVariantsKeyRef.current = exercise.id;
    setSelectedVariants(existingVariants);
    initialVariantIdsRef.current = existingVariants.map((v) => v.id);
  }, [isOpen, shouldLoadChildVariants, exercise?.id, existingVariants]);

  const handleFormSubmit = async (data: ExerciseFormData) => {
    // Include the uploaded image URL and variant relationships
    const finalData: ExerciseFormData = {
      ...data,
      mediaUrl: uploadedImageUrl || data.mediaUrl,
      ...(showVariantRelations
        ? {
            variantOf: data.variantOf || null,
            variantIds: !data.variantOf ? selectedVariants.map((v) => v.id) : [],
            initialVariantIds: initialVariantIdsRef.current,
          }
        : {}),
    };
    await onSubmit(finalData);
  };

  const resolveCurrentImageUrl = (rawUrl: string): string => {
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    if (/^(https?:|data:)/i.test(trimmed)) return trimmed;
    try {
      return new URL(trimmed, window.location.origin).href;
    } catch {
      return trimmed;
    }
  };

  const generateAiImage = async (
    exerciseName: string,
    description: string,
    currentImageUrl: string
  ): Promise<string> => {
    setIsGeneratingImage(true);
    try {
      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          adminImageGeneration
            ? { exerciseName, description, preset: 'admin' }
            : { exerciseName, description, currentImageUrl }
        ),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.imageUrl) {
        throw new Error(data?.error || 'Nie udało się wygenerować obrazka.');
      }
      return data.imageUrl;
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const handleGenerateImage = async () => {
    const exerciseName = form.getValues('name')?.trim() || '';
    const description = form.getValues('description')?.trim() || '';
    if (!exerciseName && !description) {
      toast({
        title: "Błąd",
        description: "Wprowadź najpierw nazwę lub opis ćwiczenia.",
        variant: "destructive"
      });
      return;
    }
    const exerciseKey = exercise?.id ?? 'new';
    const rawCurrentImage = (uploadedImageUrl || form.getValues('mediaUrl') || '').trim();
    const currentImageUrl =
      rawCurrentImage && !isVideoFileUrl(rawCurrentImage)
        ? resolveCurrentImageUrl(rawCurrentImage)
        : '';
    try {
      const imageUrl = await generateAiImage(exerciseName, description, currentImageUrl);
      if (openExerciseKeyRef.current === exerciseKey) {
        setUploadedImageUrl(imageUrl);
        form.setValue('mediaUrl', imageUrl, { shouldDirty: true, shouldValidate: true });
      }
      // Zapis od razu, żeby opłacony obrazek nie przepadł po zamknięciu formularza.
      const saveNow = adminImageGeneration && Boolean(exercise?.id);
      if (saveNow && exercise) {
        try {
          await updateDoc('exercises', exercise.id, { mediaUrl: imageUrl, image: imageUrl });
          onImageSaved?.();
        } catch {
          throw new Error('Obrazek został wygenerowany, ale nie udało się go zapisać. Zapisz formularz, aby spróbować ponownie.');
        }
      }
      toast({
        title: "Sukces!",
        description: saveNow
          ? "Obrazek został wygenerowany i ustawiony jako obrazek ćwiczenia."
          : "Obrazek został wygenerowany.",
      });
    } catch (error) {
      toast({
        title: "Błąd",
        description: error instanceof Error && error.message ? error.message : "Nie udało się wygenerować obrazka.",
        variant: "destructive"
      });
    }
  };

  const clearImage = () => {
    setUploadedImageUrl('');
    form.setValue('mediaUrl', '');
  };

  const handleCropCurrentImage = async () => {
    if (!uploadedImageUrl || isVideoFileUrl(uploadedImageUrl)) return;
    const exerciseKey = exercise?.id ?? 'new';
    setIsLoadingCropImage(true);
    try {
      const response = await fetch(uploadedImageUrl);
      if (!response.ok) {
        throw new Error(`Nie udało się pobrać obrazka (HTTP ${response.status}).`);
      }
      const blob = await response.blob();
      if (blob.type && !blob.type.startsWith('image/') && blob.type !== 'application/octet-stream') {
        throw new Error('Obecnie ustawiony plik nie jest obsługiwanym obrazkiem.');
      }
      if (openExerciseKeyRef.current !== exerciseKey) return;
      const mimeType = blob.type.startsWith('image/') ? blob.type : 'image/png';
      const ext = mimeType.split('/')[1]?.split('+')[0] || 'png';
      setImageToCrop(new File([blob], `exercise-crop.${ext}`, { type: mimeType }));
    } catch (error) {
      toast({
        title: "Błąd",
        description:
          error instanceof Error && error.message && !error.message.includes('Failed to fetch')
            ? error.message
            : "Nie udało się wczytać obecnego obrazka do kadrowania.",
        variant: "destructive"
      });
    } finally {
      setIsLoadingCropImage(false);
    }
  };

  // Przycięty i skonwertowany obrazek trafia na serwer dopiero po potwierdzeniu.
  const uploadCroppedImage = async (file: File) => {
    setIsUploadingImage(true);
    try {
      const [uploaded] = await uploadClientFiles([file]);
      setUploadedImageUrl(uploaded.url);
      form.setValue('mediaUrl', uploaded.url);
      setImageToCrop(null);
      toast({ title: "Sukces!", description: "Obrazek został przesłany." });
    } catch (error) {
      toast({
        title: "Błąd",
        description: `Nie udało się przesłać obrazka: ${error instanceof Error ? error.message : ''}`,
        variant: "destructive"
      });
    } finally {
      setIsUploadingImage(false);
    }
  };

  const animationUrl = form.watch('animationUrl');
  const currentVariantOf = form.watch('variantOf');

  const clearAnimation = () => {
    form.setValue('animationUrl', '', { shouldDirty: true });
  };

  const handleGenerateAnimation = async () => {
    const { name, instructions, mainMuscleGroups } = form.getValues();
    if (!name?.trim()) {
      toast({
        title: "Błąd",
        description: "Wprowadź najpierw nazwę ćwiczenia.",
        variant: "destructive"
      });
      return;
    }

    const exerciseKey = exercise?.id ?? 'new';
    const fail = (message: string) => {
      setGeneratingAnimationFor(null);
      toast({ title: "Błąd", description: message, variant: "destructive" });
    };

    setGeneratingAnimationFor(exerciseKey);
    try {
      const res = await fetch('/api/admin/exercises/generate-animation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, instructions, muscleGroups: mainMuscleGroups }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.taskId) {
        throw new Error(data?.error || 'Nie udało się zlecić generowania animacji.');
      }

      const params = new URLSearchParams({ taskId: data.taskId });
      if (exercise?.id) params.set('exerciseId', exercise.id);
      const startedAt = Date.now();

      const poll = async () => {
        try {
          const pollRes = await fetch(`/api/admin/exercises/generate-animation?${params}`);
          const result = await pollRes.json().catch(() => null);
          if (!pollRes.ok) throw new Error(result?.error || 'Nie udało się sprawdzić statusu animacji.');

          if (result.status === 'completed') {
            setGeneratingAnimationFor(null);
            if (openExerciseKeyRef.current === exerciseKey) {
              form.setValue('animationUrl', result.url, { shouldDirty: true });
            }
            toast({
              title: "Sukces!",
              description: exercise?.id
                ? `Animacja „${name}” została wygenerowana i zapisana.`
                : "Animacja została wygenerowana.",
            });
            return;
          }
          if (result.status === 'failed') {
            throw new Error(result.error || 'Generowanie animacji nie powiodło się.');
          }
          if (Date.now() - startedAt > ANIMATION_POLL_TIMEOUT_MS) {
            throw new Error('Generowanie animacji trwa zbyt długo. Spróbuj ponownie później.');
          }
          animationPollRef.current = setTimeout(poll, ANIMATION_POLL_INTERVAL_MS);
        } catch (error) {
          fail(error instanceof Error ? error.message : 'Nie udało się wygenerować animacji.');
        }
      };
      animationPollRef.current = setTimeout(poll, ANIMATION_POLL_INTERVAL_MS);
    } catch (error) {
      fail(error instanceof Error ? error.message : 'Nie udało się wygenerować animacji.');
    }
  };

  const isGeneratingAnimation = generatingAnimationFor !== null;

  const isEditMode = !!exercise;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-[500px] md:max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-headline">
            {isEditMode ? 'Edytuj Ćwiczenie' : 'Dodaj Nowe Ćwiczenie'}
          </DialogTitle>
          <DialogDescription>
            {isEditMode ? 'Zaktualizuj szczegóły tego ćwiczenia.' : 'Wprowadź szczegóły nowego ćwiczenia.'}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleFormSubmit)} className="grid grid-cols-1 gap-6 py-4 md:grid-cols-2">
            {/* Lewa kolumna: dane ćwiczenia */}
            <div className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nazwa</FormLabel>
                    <FormControl><Input {...field} disabled={isSubmitting} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {showPublished && (
                <FormField
                  control={form.control}
                  name="published"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between gap-4 rounded-lg border p-3">
                      <div className="space-y-0.5">
                        <FormLabel>Opublikowane</FormLabel>
                        <FormDescription>
                          Tylko opublikowane ćwiczenia widzą użytkownicy aplikacji.
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch
                          checked={Boolean(field.value)}
                          onCheckedChange={field.onChange}
                          disabled={isSubmitting}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              )}

              {showPublished && (
                <FormField
                  control={form.control}
                  name="completed"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between gap-4 rounded-lg border p-3">
                      <div className="space-y-0.5">
                        <FormLabel>Kompletne</FormLabel>
                        <FormDescription>
                          Ćwiczenie jest sprawdzone i niczego w nim nie brakuje. Nie zmienia tego, kto je widzi.
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch
                          checked={Boolean(field.value)}
                          onCheckedChange={field.onChange}
                          disabled={isSubmitting}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              )}

              {showVariantRelations && (
                <ExerciseVariantRelationsSection
                  exerciseId={exercise?.id}
                  variantOf={currentVariantOf}
                  onVariantOfChange={(next) => form.setValue('variantOf', next, { shouldDirty: true })}
                  selectedVariants={selectedVariants}
                  isLoadingVariants={shouldLoadChildVariants && isLoadingVariants && syncedVariantsKeyRef.current !== exercise?.id}
                  onAddVariant={(variant) =>
                    setSelectedVariants((prev) =>
                      prev.some((v) => v.id === variant.id) ? prev : [...prev, variant]
                    )
                  }
                  onRemoveVariant={(variantId) =>
                    setSelectedVariants((prev) => prev.filter((v) => v.id !== variantId))
                  }
                  disabled={isSubmitting}
                />
              )}

              <FormField
                control={form.control}
                name="mainMuscleGroups"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Główne grupy mięśniowe</FormLabel>
                    <FormControl>
                      <MultiSelect
                        selected={field.value}
                        options={muscleGroupOptions}
                        onChange={field.onChange}
                        placeholder="Wybierz grupy mięśniowe"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="secondaryMuscleGroups"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Poboczne grupy mięśniowe</FormLabel>
                    <FormControl>
                      <MultiSelect
                        selected={field.value || []}
                        options={muscleGroupOptions}
                        onChange={field.onChange}
                        placeholder="Wybierz poboczne grupy"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem className="space-y-3">
                    <FormLabel>Typ ćwiczenia</FormLabel>
                    <FormDescription className="text-xs">
                      Wybierz jak mierzone będą serie tego ćwiczenia
                    </FormDescription>
                    <FormControl>
                      <div className="grid grid-cols-1 gap-3">
                        {/* Weight option */}
                        <div
                          onClick={() => !isSubmitting && field.onChange('weight')}
                          className={cn(
                            "flex items-start gap-3 p-3 rounded-lg border-2 cursor-pointer transition-all",
                            field.value === 'weight'
                              ? "border-primary bg-primary/5"
                              : "border-muted hover:border-muted-foreground/50"
                          )}
                        >
                          <div className={cn(
                            "flex items-center justify-center h-10 w-10 rounded-full shrink-0",
                            field.value === 'weight' ? "bg-primary text-primary-foreground" : "bg-muted"
                          )}>
                            <Dumbbell className="h-5 w-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between">
                              <span className="font-medium">Na ciężar (kg)</span>
                              {field.value === 'weight' && <Check className="h-4 w-4 text-primary" />}
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Ćwiczenia z obciążeniem - np. wyciskanie sztangi, przysiady ze sztangą
                            </p>
                          </div>
                        </div>

                        {/* Reps option */}
                        <div
                          onClick={() => !isSubmitting && field.onChange('reps')}
                          className={cn(
                            "flex items-start gap-3 p-3 rounded-lg border-2 cursor-pointer transition-all",
                            field.value === 'reps'
                              ? "border-primary bg-primary/5"
                              : "border-muted hover:border-muted-foreground/50"
                          )}
                        >
                          <div className={cn(
                            "flex items-center justify-center h-10 w-10 rounded-full shrink-0",
                            field.value === 'reps' ? "bg-primary text-primary-foreground" : "bg-muted"
                          )}>
                            <Repeat className="h-5 w-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between">
                              <span className="font-medium">Na powtórzenia</span>
                              {field.value === 'reps' && <Check className="h-4 w-4 text-primary" />}
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Ćwiczenia z masą ciała - np. podciąganie, pompki, dipy
                            </p>
                          </div>
                        </div>

                        {/* Duration option */}
                        <div
                          onClick={() => !isSubmitting && field.onChange('duration')}
                          className={cn(
                            "flex items-start gap-3 p-3 rounded-lg border-2 cursor-pointer transition-all",
                            field.value === 'duration'
                              ? "border-primary bg-primary/5"
                              : "border-muted hover:border-muted-foreground/50"
                          )}
                        >
                          <div className={cn(
                            "flex items-center justify-center h-10 w-10 rounded-full shrink-0",
                            field.value === 'duration' ? "bg-primary text-primary-foreground" : "bg-muted"
                          )}>
                            <Timer className="h-5 w-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between">
                              <span className="font-medium">Na czas</span>
                              {field.value === 'duration' && <Check className="h-4 w-4 text-primary" />}
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Ćwiczenia czasowe - np. plank, izometria, rozciąganie
                            </p>
                          </div>
                        </div>
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Opis</FormLabel>
                    <FormControl>
                      <Textarea {...field} className="min-h-[120px]" disabled={isSubmitting} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="instructions"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Instrukcje</FormLabel>
                    <FormControl>
                      <Textarea {...field} className="min-h-[120px]" disabled={isSubmitting} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Setup details (zapisywane w `setup`) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {([
                  { name: 'bodyPart', label: SETUP_GROUPS.bodyPart, placeholder: 'np. Uda', suggestions: SETUP_SUGGESTIONS.bodyPart },
                  { name: 'equipment', label: SETUP_GROUPS.equipment, placeholder: 'np. hantle', suggestions: SETUP_SUGGESTIONS.equipment },
                  { name: 'category', label: SETUP_GROUPS.category, placeholder: 'np. siłowe', suggestions: SETUP_SUGGESTIONS.category },
                ] as const).map(({ name, label, placeholder, suggestions }) => (
                  <FormField
                    key={name}
                    control={form.control}
                    name={name}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{label}</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            value={field.value || ''}
                            list={`exercise-${name}-options`}
                            placeholder={placeholder}
                            disabled={isSubmitting}
                          />
                        </FormControl>
                        <datalist id={`exercise-${name}-options`}>
                          {suggestions.map((value) => <option key={value} value={value} />)}
                        </datalist>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ))}
              </div>

            </div>

            {/* Prawa kolumna: media */}
            <div className="space-y-4">
              {/* Image Selection Section */}
              {showImageUpload && (
                <FormItem>
                  <FormLabel>Obrazek ćwiczenia</FormLabel>

                  {/* Image Preview */}
                  {uploadedImageUrl && (
                    <>
                      <div className="relative w-full h-40 mb-2 rounded-lg overflow-hidden bg-muted">
                        <Image
                          src={uploadedImageUrl}
                          alt="Podgląd obrazka"
                          fill
                          className="object-cover"
                        />
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon"
                          className="absolute top-2 right-2 h-8 w-8"
                          onClick={clearImage}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                      {!isVideoFileUrl(uploadedImageUrl) && (
                        <Button
                          type="button"
                          variant="outline"
                          className="mb-3 w-full"
                          disabled={isSubmitting || isUploadingImage || isLoadingCropImage || isGeneratingImage}
                          onClick={handleCropCurrentImage}
                        >
                          {isLoadingCropImage ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          ) : (
                            <Crop className="mr-2 h-4 w-4" />
                          )}
                          Wykadruj obecne zdjęcie
                        </Button>
                      )}
                    </>
                  )}

                  <Tabs value={imageSourceTab} onValueChange={setImageSourceTab} className="w-full">
                    <TabsList className="grid w-full grid-cols-3">
                      <TabsTrigger value="upload" className="text-xs">
                        <Upload className="h-3 w-3 mr-1" />
                        Prześlij
                      </TabsTrigger>
                      <TabsTrigger value="ai" className="text-xs">
                        <Sparkles className="h-3 w-3 mr-1" />
                        Generuj AI
                      </TabsTrigger>
                      <TabsTrigger value="url" className="text-xs">
                        <Link className="h-3 w-3 mr-1" />
                        URL
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="upload" className="mt-3">
                      <LocalUploadButton
                        accept="image/*,image/gif"
                        label="Prześlij obrazek lub GIF"
                        disabled={isSubmitting || isUploadingImage}
                        onSelect={(files) => setImageToCrop(files[0])}
                        dropzone
                      />
                      <p className="mt-2 text-xs text-muted-foreground">
                        Obrazek zostanie przycięty do 1:1 i zapisany jako WebP 480×480 px.
                      </p>
                    </TabsContent>

                    <TabsContent value="ai" className="mt-3">
                      <div className="space-y-2">
                        <p className="text-xs text-muted-foreground">
                          {adminImageGeneration
                            ? 'Wygeneruj miniaturkę AI na podstawie nazwy i opisu ćwiczenia. W zapisanym ćwiczeniu od razu zastąpi obecny obrazek.'
                            : 'Wygeneruj miniaturkę AI na podstawie obecnego zdjęcia, nazwy i opisu ćwiczenia.'}
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full"
                          onClick={handleGenerateImage}
                          disabled={isGeneratingImage || isSubmitting}
                        >
                          {isGeneratingImage ? (
                            <>
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              Generowanie...
                            </>
                          ) : (
                            <>
                              <Sparkles className="mr-2 h-4 w-4" />
                              Wygeneruj obrazek
                            </>
                          )}
                        </Button>
                      </div>
                    </TabsContent>

                    <TabsContent value="url" className="mt-3">
                      <FormField
                        control={form.control}
                        name="mediaUrl"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <Input
                                {...field}
                                placeholder="https://example.com/image.jpg"
                                disabled={isSubmitting}
                                onChange={(e) => {
                                  field.onChange(e);
                                  setUploadedImageUrl(e.target.value);
                                }}
                              />
                            </FormControl>
                            <FormDescription className="text-xs">
                              Wprowadź URL do zdjęcia lub wideo
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </TabsContent>
                  </Tabs>

                  {/* Poza zakładkami: przycina też stop-klatkę z animacji. */}
                  <ExerciseImageCropDialog
                    file={imageToCrop}
                    onCancel={() => setImageToCrop(null)}
                    onConfirm={uploadCroppedImage}
                    isSubmitting={isUploadingImage}
                  />
                </FormItem>
              )}

              {/* Animation Section */}
              {showImageUpload && (
                <FormItem>
                  <FormLabel>Animacja ćwiczenia</FormLabel>
                  <FormDescription className="text-xs">
                    Wyświetlana w szczegółach ćwiczenia zamiast obrazka.
                  </FormDescription>

                  {/* Animation Preview */}
                  {animationUrl && (
                    <div className="relative w-full h-40 mb-3 rounded-lg overflow-hidden bg-muted">
                      {isVideoFileUrl(animationUrl) ? (
                        <video
                          key={animationUrl}
                          src={animationUrl}
                          className="w-full h-full object-contain"
                          autoPlay
                          loop
                          muted
                          playsInline
                        />
                      ) : (
                        <Image
                          src={animationUrl}
                          alt="Podgląd animacji"
                          fill
                          className="object-contain"
                          unoptimized
                        />
                      )}
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        className="absolute top-2 right-2 h-8 w-8"
                        onClick={clearAnimation}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  )}

                  {isVideoFileUrl(animationUrl) && (
                    <Button
                      type="button"
                      variant="outline"
                      className="mb-3 w-full"
                      disabled={isSubmitting || isUploadingImage}
                      onClick={() => setFrameVideoUrl(animationUrl || null)}
                    >
                      <Camera className="mr-2 h-4 w-4" />
                      Ustaw stop-klatkę jako zdjęcie
                    </Button>
                  )}
                  <ExerciseFrameCaptureDialog
                    videoUrl={frameVideoUrl}
                    onCancel={() => setFrameVideoUrl(null)}
                    onCapture={(file) => {
                      setFrameVideoUrl(null);
                      setImageToCrop(file);
                    }}
                  />

                  <Tabs value={animationSourceTab} onValueChange={setAnimationSourceTab} className="w-full">
                    <TabsList className={cn("grid w-full", showAiAnimation ? "grid-cols-3" : "grid-cols-2")}>
                      <TabsTrigger value="upload" className="text-xs">
                        <Upload className="h-3 w-3 mr-1" />
                        Prześlij
                      </TabsTrigger>
                      {showAiAnimation && (
                        <TabsTrigger value="ai" className="text-xs">
                          <Sparkles className="h-3 w-3 mr-1" />
                          Generuj AI
                        </TabsTrigger>
                      )}
                      <TabsTrigger value="url" className="text-xs">
                        <Link className="h-3 w-3 mr-1" />
                        URL
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="upload" className="mt-3">
                      <LocalUploadButton
                        accept="video/mp4,video/webm,image/gif"
                        label={animationUrl ? 'Zmień plik animacji' : 'Prześlij plik animacji'}
                        disabled={isSubmitting}
                        dropzone
                        onComplete={(files) => {
                          if (files.length > 0) {
                            form.setValue('animationUrl', files[0].url, { shouldDirty: true });
                            toast({ title: "Sukces!", description: "Animacja została przesłana." });
                          }
                        }}
                        onError={(error) => {
                          toast({
                            title: "Błąd",
                            description: `Nie udało się przesłać animacji: ${error.message}`,
                            variant: "destructive"
                          });
                        }}
                      />
                      <p className="mt-2 text-xs text-muted-foreground">
                        MP4, WebM lub GIF, maks. 128 MB.
                      </p>
                    </TabsContent>

                    {showAiAnimation && (
                      <TabsContent value="ai" className="mt-3">
                        <div className="space-y-2">
                          <p className="text-xs text-muted-foreground">
                            Generuje 5-sekundowy instruktaż wideo (480p, 4:3) z nazwy, instrukcji
                            i głównych grup mięśniowych. Trwa to 1–5 minut i jest płatne
                            (ok. 0,25 USD za animację).
                          </p>
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full"
                            onClick={handleGenerateAnimation}
                            disabled={isGeneratingAnimation || isSubmitting}
                          >
                            {isGeneratingAnimation ? (
                              <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                Generowanie animacji...
                              </>
                            ) : (
                              <>
                                <Sparkles className="mr-2 h-4 w-4" />
                                {animationUrl ? 'Wygeneruj nową animację' : 'Wygeneruj animację'}
                              </>
                            )}
                          </Button>
                          {isGeneratingAnimation && (
                            <p className="text-xs text-muted-foreground">
                              Możesz dalej edytować ćwiczenie — animacja pojawi się tutaj, gdy będzie gotowa.
                            </p>
                          )}
                        </div>
                      </TabsContent>
                    )}

                    <TabsContent value="url" className="mt-3">
                      <FormField
                        control={form.control}
                        name="animationUrl"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <Input
                                {...field}
                                value={field.value || ''}
                                placeholder="https://example.com/animation.mp4"
                                disabled={isSubmitting}
                              />
                            </FormControl>
                            <FormDescription className="text-xs">
                              Wprowadź URL do pliku MP4, WebM lub GIF
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </TabsContent>
                  </Tabs>
                </FormItem>
              )}
            </div>

            <DialogFooter className="pt-4 md:col-span-2">
              <DialogClose asChild>
                <Button type="button" variant="secondary" disabled={isSubmitting}>Anuluj</Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {isEditMode ? 'Zapisz zmiany' : 'Dodaj ćwiczenie'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}