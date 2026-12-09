'use client';

import { apiFetch, resolveMediaUrl, toAbsoluteMediaUrl } from '@/lib/api-client';
import { LocalUploadButton } from '@/components/shared/LocalUploadButton';
import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { MuscleGroupName, MuscleGroup } from '@/lib/types';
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
} from 'lucide-react';
import { ExerciseFormData, ExerciseFormProps } from './types';
import { t } from '@/i18n';

const exerciseSchema = z.object({
  name: z.string().min(1, t('Nazwa jest wymagana.')),
  mainMuscleGroups: z.array(z.string()).min(1, t('Przynajmniej jedna główna grupa mięśniowa jest wymagana.')),
  secondaryMuscleGroups: z.array(z.string()).optional(),
  instructions: z.string().optional(),
  mediaUrl: z
    .string()
    .refine(
      (value) => value === '' || /^(https?:\/\/|\/)/.test(value),
      t('Nieprawidłowy URL multimediów.'),
    )
    .optional(),
  type: z.enum(['weight', 'duration', 'reps'], { required_error: t('Typ ćwiczenia jest wymagany.') }).optional(),
  description: z.string().optional(),
});

interface ExerciseFormDialogProps {
  exercise: {
    id: string;
    name: string;
    mainMuscleGroups?: { name: string }[];
    secondaryMuscleGroups?: { name: string }[];
    muscleGroup?: string;
    instructions?: string;
    description?: string;
    mediaUrl?: string;
    image?: string;
    type?: 'weight' | 'duration' | 'reps';
  } | null;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: ExerciseFormData) => Promise<void>;
  isSubmitting: boolean;
  muscleGroupOptions: { label: string; value: string }[];
  showImageUpload?: boolean;
}

export function ExerciseFormDialog({
  exercise,
  isOpen,
  onClose,
  onSubmit,
  isSubmitting,
  muscleGroupOptions,
  showImageUpload = true,
}: ExerciseFormDialogProps) {
  const { toast } = useToast();
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string>(
    exercise?.mediaUrl || exercise?.image || ''
  );
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [imageSourceTab, setImageSourceTab] = useState<string>(
    uploadedImageUrl ? 'url' : 'upload'
  );

  const form = useForm<ExerciseFormData>({
    resolver: zodResolver(exerciseSchema),
    defaultValues: {
      name: exercise?.name || '',
      mainMuscleGroups: exercise?.mainMuscleGroups?.map(mg => mg.name) ||
        (exercise?.muscleGroup ? [exercise.muscleGroup] : []),
      secondaryMuscleGroups: exercise?.secondaryMuscleGroups?.map(mg => mg.name) || [],
      instructions: exercise?.instructions || exercise?.description || '',
      mediaUrl: exercise?.mediaUrl || exercise?.image || '',
      type: exercise?.type || 'weight',
      description: exercise?.description || '',
    },
  });

  useEffect(() => {
    if (isOpen) {
      if (exercise) {
        form.reset({
          name: exercise.name || '',
          mainMuscleGroups: exercise.mainMuscleGroups?.map(mg => mg.name) ||
            (exercise.muscleGroup ? [exercise.muscleGroup] : []),
          secondaryMuscleGroups: exercise.secondaryMuscleGroups?.map(mg => mg.name) || [],
          instructions: exercise.instructions || exercise.description || '',
          mediaUrl: exercise.mediaUrl || exercise.image || '',
          type: exercise.type || 'weight',
          description: exercise.description || '',
        });
        setUploadedImageUrl(exercise.mediaUrl || exercise.image || '');
      } else {
        form.reset({
          name: '',
          mainMuscleGroups: [],
          secondaryMuscleGroups: [],
          instructions: '',
          mediaUrl: '',
          type: 'weight',
          description: '',
        });
        setUploadedImageUrl('');
      }
    }
  }, [exercise, isOpen, form]);

  const handleFormSubmit = async (data: ExerciseFormData) => {
    // Include the uploaded image URL
    const finalData = {
      ...data,
      mediaUrl: uploadedImageUrl || data.mediaUrl,
    };
    await onSubmit(finalData);
  };

  const generateAiImage = async (exerciseName: string, currentImageUrl: string): Promise<string> => {
    setIsGeneratingImage(true);
    try {
      const res = await apiFetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exerciseName, currentImageUrl }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.imageUrl) {
        throw new Error(data?.error || 'Failed to generate image');
      }
      return data.imageUrl;
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const handleGenerateImage = async () => {
    const exerciseName = form.getValues('name')?.trim();
    if (!exerciseName) {
      toast({
        title: t('Błąd'),
        description: t('Wprowadź najpierw nazwę ćwiczenia.'),
        variant: "destructive"
      });
      return;
    }
    const rawCurrentImage = (uploadedImageUrl || form.getValues('mediaUrl') || '').trim();
    const currentImageUrl = rawCurrentImage ? toAbsoluteMediaUrl(rawCurrentImage) : '';
    try {
      const imageUrl = await generateAiImage(exerciseName, currentImageUrl);
      setUploadedImageUrl(imageUrl);
      form.setValue('mediaUrl', imageUrl, { shouldDirty: true, shouldValidate: true });
      toast({ title: t('Sukces!'), description: t('Obrazek został wygenerowany.') });
    } catch (error) {
      toast({
        title: t('Błąd'),
        description: t('Nie udało się wygenerować obrazka.'),
        variant: "destructive"
      });
    }
  };

  const clearImage = () => {
    setUploadedImageUrl('');
    form.setValue('mediaUrl', '');
  };

  const isEditMode = !!exercise;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-headline">
            {isEditMode ? t('Edytuj Ćwiczenie') : t('Dodaj Nowe Ćwiczenie')}
          </DialogTitle>
          <DialogDescription>
            {isEditMode ? t('Zaktualizuj szczegóły tego ćwiczenia.') : t('Wprowadź szczegóły nowego ćwiczenia.')}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-4 py-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Nazwa')}</FormLabel>
                  <FormControl><Input {...field} disabled={isSubmitting} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="mainMuscleGroups"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Główne grupy mięśniowe')}</FormLabel>
                  <FormControl>
                    <MultiSelect
                      selected={field.value}
                      options={muscleGroupOptions}
                      onChange={field.onChange}
                      placeholder={t('Wybierz grupy mięśniowe')}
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
                  <FormLabel>{t('Poboczne grupy mięśniowe')}</FormLabel>
                  <FormControl>
                    <MultiSelect
                      selected={field.value || []}
                      options={muscleGroupOptions}
                      onChange={field.onChange}
                      placeholder={t('Wybierz poboczne grupy')}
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
                  <FormLabel>{t('Typ ćwiczenia')}</FormLabel>
                  <FormDescription className="text-xs">
                    {t('Wybierz jak mierzone będą serie tego ćwiczenia')}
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
                            <span className="font-medium">{t('Na ciężar (kg)')}</span>
                            {field.value === 'weight' && <Check className="h-4 w-4 text-primary" />}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {t('Ćwiczenia z obciążeniem - np. wyciskanie sztangi, przysiady ze sztangą')}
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
                            <span className="font-medium">{t('Na powtórzenia')}</span>
                            {field.value === 'reps' && <Check className="h-4 w-4 text-primary" />}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {t('Ćwiczenia z masą ciała - np. podciąganie, pompki, dipy')}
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
                            <span className="font-medium">{t('Na czas')}</span>
                            {field.value === 'duration' && <Check className="h-4 w-4 text-primary" />}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {t('Ćwiczenia czasowe - np. plank, izometria, rozciąganie')}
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
              name="instructions"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Instrukcje')}</FormLabel>
                  <FormControl><Textarea {...field} disabled={isSubmitting} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Image Selection Section */}
            {showImageUpload && (
              <FormItem>
                <FormLabel>{t('Obrazek ćwiczenia')}</FormLabel>

                {/* Image Preview */}
                {uploadedImageUrl && (
                  <div className="relative w-full h-40 mb-3 rounded-lg overflow-hidden bg-muted">
                    <img
                      src={resolveMediaUrl(uploadedImageUrl)}
                      alt={t('Podgląd obrazka')}
                      className="absolute inset-0 w-full h-full object-cover"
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
                )}

                <Tabs value={imageSourceTab} onValueChange={setImageSourceTab} className="w-full">
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="upload" className="text-xs">
                      <Upload className="h-3 w-3 mr-1" />
                      {t('Prześlij')}
                    </TabsTrigger>
                    <TabsTrigger value="ai" className="text-xs">
                      <Sparkles className="h-3 w-3 mr-1" />
                      {t('Generuj AI')}
                    </TabsTrigger>
                    <TabsTrigger value="url" className="text-xs">
                      <Link className="h-3 w-3 mr-1" />
                      {/* i18n-ignore */}
                      URL
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="upload" className="mt-3">
                    <LocalUploadButton
                      accept="image/*,image/gif"
                      label={t('Prześlij obrazek lub GIF')}
                      disabled={isSubmitting}
                      onComplete={(files) => {
                        if (files.length > 0) {
                          setUploadedImageUrl(files[0].url);
                          form.setValue('mediaUrl', files[0].url);
                          toast({ title: t('Sukces!'), description: t('Obrazek został przesłany.') });
                        }
                      }}
                      onError={(error) => {
                        toast({
                          title: t('Błąd'),
                          description: t('Nie udało się przesłać obrazka: {error}', { error: error.message }),
                          variant: "destructive"
                        });
                      }}
                    />
                    <p className="mt-2 text-xs text-muted-foreground">
                      {t('Obrazek lub GIF, maks. 128 MB.')}
                    </p>
                  </TabsContent>

                  <TabsContent value="ai" className="mt-3">
                    <div className="space-y-2">
                      <p className="text-xs text-muted-foreground">
                        {t('Wygeneruj obrazek na podstawie nazwy ćwiczenia używając AI.')}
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
                            {t('Generowanie...')}
                          </>
                        ) : (
                          <>
                            <Sparkles className="mr-2 h-4 w-4" />
                            {t('Wygeneruj obrazek')}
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
                            {t('Wprowadź URL do zdjęcia lub wideo')}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </TabsContent>
                </Tabs>
              </FormItem>
            )}

            <DialogFooter className="pt-4 gap-2 flex flex-row-reverse">
              <DialogClose asChild>
                <Button type="button" variant="secondary" disabled={isSubmitting}>{t('Anuluj')}</Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {isEditMode ? t('Zapisz zmiany') : t('Dodaj ćwiczenie')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}