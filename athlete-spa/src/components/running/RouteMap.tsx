'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import MapGL, { Layer, Marker, NavigationControl, Source, type LayerProps, type MapRef } from 'react-map-gl/mapbox';
import type { ExpressionSpecification } from 'mapbox-gl';
import type { FeatureCollection, LineString } from 'geojson';
import * as polyline from 'polyline-encoded';
import { Plane, RotateCcw, X } from '@/components/icons';
import { useTheme } from 'next-themes';
import 'mapbox-gl/dist/mapbox-gl.css';
import { MapUnavailable } from '@/components/running/MapUnavailable';
import { LIGHT_PRESET, MAPBOX_TOKEN, MAP_STYLE, MAP_STYLE_STANDARD, lanes3dConfig, prefersReducedMotion } from '@/lib/mapbox';
import { useAccentHex } from '@/lib/color-scheme';
import { cumulativeDistances, formatPaceSec, paceColor, type KmSegment, type LatLngTuple } from '@/lib/run-pace';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

interface RouteMapProps {
    polyline: string;
    /** Per-kilometre pieces coloured by pace; without them the route is drawn in one colour. */
    segments?: KmSegment[];
    /** Mapbox Standard with 3D Lanes, plus a street-level flight along the route that brings them into view. */
    lanes3d?: boolean;
    className?: string;
}

/** `draw`: the line draws itself in the overview; `fly`: the camera follows it at street level; `idle`: all drawn. */
type PlayMode = 'draw' | 'fly' | 'idle';

type LngLat = [number, number];

/** Pause after the map loads, so the route starts drawing once the tiles are in view. */
const START_DELAY_MS = 400;

const easeInOutQuad = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Longer runs take longer to draw, within bounds that keep it from dragging. */
const drawDuration = (totalMeters: number) => Math.min(7000, Math.max(3500, totalMeters * 0.5));

/** Close enough for lane markings, which Mapbox draws from zoom 17. */
const FLIGHT_CAMERA = { zoom: 17.2, pitch: 60 };

/** Slow enough for tiles to keep up on a short run, without a long one taking minutes. */
const flightDuration = (totalMeters: number) => Math.min(90_000, Math.max(15_000, totalMeters * 16));

/** How far ahead the flight looks for its heading, so GPS jitter doesn't shake the camera. */
const LOOK_AHEAD_M = 80;

/** Time constant of the camera's turns. */
const TURN_MS = 900;

const OVERVIEW_FIT = { padding: 40, maxZoom: 17 };

const toLngLat = ([lat, lng]: LatLngTuple): LngLat => [lng, lat];

/** Where `progress` (0–1 of the route's length) lands on the route. */
function pointAt(route: LngLat[], fractions: number[], progress: number): LngLat {
    if (progress <= 0) return route[0];
    if (progress >= 1) return route[route.length - 1];

    let lo = 0;
    let hi = fractions.length - 1;
    while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (fractions[mid] <= progress) lo = mid;
        else hi = mid;
    }
    const span = fractions[hi] - fractions[lo];
    const f = span > 0 ? (progress - fractions[lo]) / span : 0;
    return [route[lo][0] + (route[hi][0] - route[lo][0]) * f, route[lo][1] + (route[hi][1] - route[lo][1]) * f];
}

/** Compass heading from one point to another, in degrees. */
function headingBetween([lng1, lat1]: LngLat, [lng2, lat2]: LngLat): number {
    const east = (lng2 - lng1) * Math.cos((lat1 * Math.PI) / 180);
    return (Math.atan2(east, lat2 - lat1) * 180) / Math.PI;
}

/** `line-gradient` that steps through the kilometre colours along the line. */
function paceGradient(segments: KmSegment[], ends: number[]): ExpressionSpecification {
    const expression: (string | number | ExpressionSpecification)[] = ['step', ['line-progress'], segments[0].color];
    let last = 0;
    segments.forEach((segment, i) => {
        if (i === 0) return;
        const start = ends[i - 1];
        // Stops must strictly increase; a zero-length piece has nothing to colour.
        if (start <= last + 1e-6 || start >= 1) return;
        expression.push(start, segment.color);
        last = start;
    });
    // `step` needs at least one stop, which a run under a kilometre doesn't have.
    if (last === 0) expression.push(1, segments[0].color);
    return expression as ExpressionSpecification;
}

/**
 * A saved run's route on a Mapbox map. When the map has loaded the route draws
 * itself from start to finish with a marker running ahead of it, then offers a
 * replay. The line is revealed on the GPU via `line-trim-offset`, so a long
 * run costs no more per frame than a short one.
 *
 * The live counterpart while recording is LiveRouteMap.tsx.
 */
export function RouteMap({ polyline: encodedPolyline, segments, lanes3d = false, className = '' }: RouteMapProps) {
    const mapRef = useRef<MapRef>(null);
    const { resolvedTheme } = useTheme();
    const theme = resolvedTheme === 'light' ? 'light' : 'dark';
    // Mapbox paint can't read CSS variables, so the route takes --primary as hex.
    const routeColor = useAccentHex(theme).primary;

    const [loads, setLoads] = useState(0);
    const [play, setPlay] = useState<{ mode: PlayMode }>({ mode: 'draw' });
    // 0–1 share of the route drawn so far.
    const [progress, setProgress] = useState(0);

    const route = useMemo(() => {
        let decoded: LatLngTuple[] = [];
        try {
            decoded = polyline.decode(encodedPolyline);
        } catch {
            // Malformed polyline — treated like a run without a route.
        }
        const cumulative = cumulativeDistances(decoded);
        const total = cumulative[cumulative.length - 1] ?? 0;
        return {
            coords: decoded.map(toLngLat),
            fractions: cumulative.map(d => (total > 0 ? d / total : 0)),
            totalMeters: total,
        };
    }, [encodedPolyline]);

    // Where each kilometre piece ends along the route, as a share of its length.
    const pace = useMemo(() => {
        if (!segments || segments.length === 0) return null;
        const lengths = segments.map(s => cumulativeDistances(s.coords).at(-1) ?? 0);
        const sum = lengths.reduce((a, b) => a + b, 0);
        if (sum <= 0) return null;
        let acc = 0;
        const ends = lengths.map(l => (acc += l) / sum);
        return { ends, gradient: paceGradient(segments, ends) };
    }, [segments]);

    const bounds = useMemo(() => {
        const lngs = route.coords.map(c => c[0]);
        const lats = route.coords.map(c => c[1]);
        return [
            [Math.min(...lngs), Math.min(...lats)],
            [Math.max(...lngs), Math.max(...lats)],
        ] as [LngLat, LngLat];
    }, [route]);

    const canDraw = route.coords.length >= 2;

    useEffect(() => {
        if (loads === 0 || !canDraw) return;
        if (play.mode === 'idle' || prefersReducedMotion()) {
            setProgress(1);
            return;
        }

        setProgress(0);
        let start: number | null = null;
        let frame = 0;

        if (play.mode === 'fly') {
            const duration = flightDuration(route.totalMeters);
            const lookAhead = LOOK_AHEAD_M / Math.max(route.totalMeters, LOOK_AHEAD_M);
            const headingAt = (p: number) => {
                // Near the finish there is nothing ahead, so keep the last stretch's heading.
                const from = Math.min(p, 1 - lookAhead);
                return headingBetween(
                    pointAt(route.coords, route.fractions, from),
                    pointAt(route.coords, route.fractions, from + lookAhead)
                );
            };
            let bearing = headingAt(0);
            let last = 0;
            const fly = (now: number) => {
                start ??= now;
                const p = Math.min(1, Math.max(0, (now - start - START_DELAY_MS) / duration));
                const turn = ((((headingAt(p) - bearing) % 360) + 540) % 360) - 180;
                bearing += turn * (1 - Math.exp(-(last ? now - last : 0) / TURN_MS));
                last = now;
                mapRef.current?.jumpTo({ ...FLIGHT_CAMERA, center: pointAt(route.coords, route.fractions, p), bearing });
                setProgress(p);
                if (p < 1) frame = requestAnimationFrame(fly);
                else {
                    setPlay({ mode: 'idle' });
                    mapRef.current?.fitBounds(bounds, { ...OVERVIEW_FIT, pitch: 0, bearing: 0, duration: 2000 });
                }
            };
            frame = requestAnimationFrame(fly);
            return () => cancelAnimationFrame(frame);
        }

        const duration = drawDuration(route.totalMeters);
        const tick = (now: number) => {
            start ??= now;
            const t = Math.min(1, Math.max(0, (now - start - START_DELAY_MS) / duration));
            setProgress(easeInOutQuad(t));
            if (t < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [loads, play, canDraw, route, bounds]);

    // Mapbox Standard keeps one style for both themes; only its light changes.
    useEffect(() => {
        if (!lanes3d || loads === 0) return;
        mapRef.current?.getMap().setConfigProperty('basemap', 'lightPreset', LIGHT_PRESET[theme]);
    }, [lanes3d, loads, theme]);

    const showOverview = (mode: PlayMode) => {
        setPlay({ mode });
        if (lanes3d) mapRef.current?.fitBounds(bounds, { ...OVERVIEW_FIT, pitch: 0, bearing: 0, duration: 800 });
    };

    /** Dragging or zooming takes the camera over: the flight ends and the map stays where it is. */
    const handleUserMove = (event: { originalEvent?: unknown }) => {
        if (event.originalEvent && play.mode === 'fly') setPlay({ mode: 'idle' });
    };

    const layers = useMemo(() => {
        // Trims the not-yet-drawn tail; an empty range at the end shows the whole line.
        const trim: [number, number] = progress >= 1 ? [0, 0] : [progress, 1];
        const color = routeColor;
        // In Mapbox Standard: above the roads, below buildings and labels, and not dimmed by the night light.
        const slot = lanes3d ? { slot: 'middle' } : {};
        const glow = lanes3d ? { 'line-emissive-strength': 1 } : {};
        const casing: LayerProps = {
            id: 'route-casing',
            type: 'line',
            ...slot,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                ...glow,
                'line-color': '#ffffff',
                'line-width': 9,
                'line-opacity': theme === 'dark' ? 0.55 : 0.9,
                'line-trim-offset': trim,
            },
        };
        const line: LayerProps = {
            id: 'route-line',
            type: 'line',
            ...slot,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                ...glow,
                ...(pace ? { 'line-gradient': pace.gradient } : { 'line-color': color }),
                'line-width': 5,
                'line-trim-offset': trim,
            },
        };
        return { casing, line };
    }, [progress, pace, theme, routeColor, lanes3d]);

    const geojson = useMemo<FeatureCollection<LineString>>(
        () => ({
            type: 'FeatureCollection',
            features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: route.coords } }],
        }),
        [route]
    );

    const paces = segments?.map(s => s.paceSecPerKm).filter(p => p > 0) ?? [];

    if (!MAPBOX_TOKEN) return <MapUnavailable className={cn('h-[400px] w-full', className)} />;
    if (route.coords.length === 0) return null;

    const head = pointAt(route.coords, route.fractions, progress);
    const drawing = progress > 0 && progress < 1;

    return (
        <div>
            <div className={cn('relative h-[400px] w-full overflow-hidden', className)}>
                <MapGL
                    // A different route needs its own framing, not a camera move.
                    key={encodedPolyline}
                    ref={mapRef}
                    mapboxAccessToken={MAPBOX_TOKEN}
                    mapStyle={lanes3d ? MAP_STYLE_STANDARD : MAP_STYLE[theme]}
                    // Read once, when the map is created; later theme changes go through setConfigProperty.
                    config={lanes3d ? lanes3dConfig(theme) : undefined}
                    initialViewState={{ bounds, fitBoundsOptions: OVERVIEW_FIT }}
                    style={{ position: 'absolute', inset: 0 }}
                    // The page scrolls past the map; the wheel shouldn't get trapped in it.
                    scrollZoom={false}
                    onLoad={() => setLoads(n => n + 1)}
                    onDragStart={handleUserMove}
                    onZoomStart={handleUserMove}
                >
                    <NavigationControl showCompass={false} position="top-right" />

                    {canDraw && (
                        <Source id="route" type="geojson" data={geojson} lineMetrics>
                            {/* The white casing keeps the pace colours readable on any map. */}
                            {pace && <Layer {...layers.casing} />}
                            <Layer {...layers.line} />
                        </Source>
                    )}

                    {/* Kilometre markers appear as the line reaches them. */}
                    {segments && pace &&
                        segments.slice(0, -1).map((segment, i) => {
                            if (progress < pace.ends[i]) return null;
                            const [lng, lat] = toLngLat(segment.coords[segment.coords.length - 1]);
                            return (
                                <Marker key={segment.km} longitude={lng} latitude={lat} anchor="center">
                                    <div
                                        title={t('Km {km} · {pace} /km', { km: segment.km, pace: formatPaceSec(segment.paceSecPerKm) })}
                                        className="grid h-5 w-5 place-items-center rounded-full bg-white text-[11px] font-bold leading-none text-neutral-900 shadow"
                                        style={{ border: `2px solid ${segment.color}` }}
                                    >
                                        {segment.km}
                                    </div>
                                </Marker>
                            );
                        })}

                    <Marker longitude={route.coords[0][0]} latitude={route.coords[0][1]} anchor="center">
                        <div className="h-3 w-3 rounded-full border-2 border-white bg-volt shadow" />
                    </Marker>

                    {progress >= 1 && (
                        <Marker
                            longitude={route.coords[route.coords.length - 1][0]}
                            latitude={route.coords[route.coords.length - 1][1]}
                            anchor="center"
                        >
                            <div className="h-3 w-3 rounded-full border-2 border-white bg-destructive shadow" />
                        </Marker>
                    )}

                    {/* The runner, out in front of the line while it draws. */}
                    {drawing && (
                        <Marker longitude={head[0]} latitude={head[1]} anchor="center">
                            <span className="relative flex h-4 w-4">
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
                                <span className="relative inline-flex h-4 w-4 rounded-full border-2 border-white bg-primary shadow" />
                            </span>
                        </Marker>
                    )}
                </MapGL>

                {canDraw && (progress >= 1 || play.mode === 'fly') && (
                    <div className="absolute left-3 top-3 z-10 flex gap-2">
                        {play.mode === 'fly' ? (
                            <button type="button" onClick={() => showOverview('idle')} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-background/90 px-3 text-xs font-semibold backdrop-blur press">
                                <X className="h-3.5 w-3.5" /> {t('Zakończ przelot')}
                            </button>
                        ) : (
                            <>
                                <button type="button" onClick={() => showOverview('draw')} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-background/90 px-3 text-xs font-semibold backdrop-blur press">
                                    <RotateCcw className="h-3.5 w-3.5" /> {t('Odtwórz trasę')}
                                </button>
                                {lanes3d && !prefersReducedMotion() && (
                                    <button type="button" onClick={() => setPlay({ mode: 'fly' })} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-background/90 px-3 text-xs font-semibold backdrop-blur press">
                                        <Plane className="h-3.5 w-3.5" /> {t('Przelot 3D')}
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                )}
            </div>
            {paces.length > 1 && (
                <div className="flex items-center gap-3 border-t px-3 py-2 text-xs text-muted-foreground">
                    <span className="tabular-nums">{formatPaceSec(Math.max(...paces))} /km</span>
                    <div
                        className="h-2 flex-1 rounded-full"
                        style={{ background: `linear-gradient(90deg, ${[0, 0.2, 0.4, 0.6, 0.8, 1].map(paceColor).join(', ')})` }}
                    />
                    <span className="tabular-nums">{formatPaceSec(Math.min(...paces))} /km</span>
                </div>
            )}
        </div>
    );
}
