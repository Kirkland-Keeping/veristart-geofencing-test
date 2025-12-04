'use client';

import { ReactNode, useState, useCallback } from 'react';
import { GoogleMap, useJsApiLoader, Marker, Circle, Polygon } from '@react-google-maps/api';

interface DashboardProps {
    title?: string;
    children?: ReactNode;
}

const mapContainerStyle = {
    width: '100%',
    height: '500px',
};

const defaultCenter = { lat: 47.573321, lng: -52.700803 };

const polygonOptions = {
    fillColor: 'rgba(66, 133, 244, 0.2)',
    fillOpacity: 0.4,
    strokeColor: '#4285F4',
    strokeOpacity: 0.7,
    strokeWeight: 2,
    clickable: false,
};

const circleOptions = {
    fillColor: 'rgba(66, 133, 244, 0.2)',
    fillOpacity: 0.4,
    strokeColor: '#4285F4',
    strokeOpacity: 0.7,
    strokeWeight: 2,
    clickable: false,
};

interface Geofence {
    id: number;
    lat?: number;
    lng?: number;
    shape: 'circle' | 'triangle' | 'hexagon' | 'square' | 'custom';
    radius?: number;
    points?: { lat: number; lng: number }[];
    strokeColor?: string;
    fillColor?: string;
    showCoordinates?: boolean;
}

interface Equipment {
    id: number;
    lat: number;
    lng: number;
    name: string;
}

const colorOptions = [
    { stroke: '#4285F4', fill: 'rgba(66, 133, 244, 0.2)' }, // blue
    { stroke: '#EA4335', fill: 'rgba(234, 67, 53, 0.2)' },  // red
    { stroke: '#FBBC05', fill: 'rgba(251, 188, 5, 0.2)' },  // yellow
    { stroke: '#34A853', fill: 'rgba(52, 168, 83, 0.2)' },  // green
    { stroke: '#9C27B0', fill: 'rgba(156, 39, 176, 0.2)' }, // purple
];

export default function Dashboard({ title = 'Dashboard', children }: DashboardProps) {
    const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!;
    const { isLoaded } = useJsApiLoader({ googleMapsApiKey: GOOGLE_MAPS_API_KEY });

    const [geofences, setGeofences] = useState<Geofence[]>([]);
    const [selecting, setSelecting] = useState(false);
    const [selectedShape, setSelectedShape] = useState<'circle' | 'triangle' | 'hexagon' | 'square' | 'custom'>('circle');
    const [selectedRadius, setSelectedRadius] = useState<string>('500');
    const [mapCenter, setMapCenter] = useState(defaultCenter);

    const [selectingCustom, setSelectingCustom] = useState(false);
    const [customPolygonPoints, setCustomPolygonPoints] = useState<{ lat: number; lng: number }[]>([]);

    const [equipment, setEquipment] = useState<Equipment[]>([]);
    const [addingEquipment, setAddingEquipment] = useState(false);
    const [equipmentCounter, setEquipmentCounter] = useState(1);

    // -----------------------------
    // Map click handler
    // -----------------------------
    const handleMapClick = useCallback(
        (event: google.maps.MapMouseEvent) => {
            if (!event.latLng) return;

            const lat = event.latLng.lat();
            const lng = event.latLng.lng();

            if (addingEquipment) {
                const newEquipment: Equipment = {
                    id: Date.now(),
                    lat,
                    lng,
                    name: `Equipment ${equipmentCounter}`,
                };
                setEquipment(prev => [...prev, newEquipment]);
                setEquipmentCounter(prev => prev + 1);
                setAddingEquipment(false);
            } else if (selectedShape === 'custom' && selectingCustom) {
                setCustomPolygonPoints(prev => [...prev, { lat, lng }]);
            } else if (selecting) {
                const radiusValue = parseInt(selectedRadius);
                const radius = isNaN(radiusValue) ? 500 : radiusValue;
                const newGeofence: Geofence = {
                    id: Date.now(),
                    lat,
                    lng,
                    shape: selectedShape,
                    radius,
                    strokeColor: '#4285F4',
                    fillColor: 'rgba(66, 133, 244, 0.2)',
                };

                setGeofences(prev => [...prev, newGeofence]);
                setSelecting(false);
                setMapCenter({ lat, lng });
            }
        },
        [selecting, selectingCustom, selectedShape, selectedRadius, addingEquipment, equipmentCounter]
    );

    const handleDeleteGeofence = useCallback((id: number) => {
        setGeofences(prev => prev.filter(g => g.id !== id));
    }, []);

    const handleDeleteEquipment = useCallback((id: number) => {
        setEquipment(prev => prev.filter(e => e.id !== id));
    }, []);

    const handleRenameEquipment = useCallback((id: number, newName: string) => {
        setEquipment(prev => prev.map(e => e.id === id ? { ...e, name: newName } : e));
    }, []);

    const toggleCoordinatesDisplay = useCallback((id: number) => {
        setGeofences(prev =>
            prev.map(g => (g.id === id ? { ...g, showCoordinates: !g.showCoordinates } : g))
        );
    }, []);

    const toggleSelecting = useCallback(() => {
        if (selectedShape === 'custom') {
            setSelectingCustom(prev => !prev);
            setCustomPolygonPoints([]);
        } else {
            setSelecting(prev => !prev);
        }
    }, [selectedShape]);

    const finishCustomPolygon = () => {
        if (customPolygonPoints.length < 3) {
            alert("Custom polygon must have at least 3 points.");
            return;
        }

        const newGeofence: Geofence = {
            id: Date.now(),
            shape: 'custom',
            points: customPolygonPoints,
            strokeColor: '#4285F4',
            fillColor: 'rgba(66, 133, 244, 0.2)',
        };

        setGeofences(prev => [...prev, newGeofence]);
        setCustomPolygonPoints([]);
        setSelectingCustom(false);
    };

    const undoLastPoint = () => setCustomPolygonPoints(prev => prev.slice(0, -1));

    // -----------------------------
    // Check if point is inside geofence
    // -----------------------------
    const isPointInGeofence = (point: { lat: number; lng: number }, geofence: Geofence): boolean => {
        if (geofence.shape === 'circle' && geofence.lat !== undefined && geofence.lng !== undefined && geofence.radius !== undefined) {
            const distance = getDistanceInMeters(point.lat, point.lng, geofence.lat, geofence.lng);
            return distance <= geofence.radius;
        }

        if (['triangle', 'hexagon', 'square'].includes(geofence.shape) && geofence.lat !== undefined && geofence.lng !== undefined && geofence.radius !== undefined) {
            const polygonPath = getPolygonPath(geofence.lat, geofence.lng, geofence.shape as 'triangle' | 'hexagon' | 'square', geofence.radius);
            return isPointInPolygon(point, polygonPath);
        }

        if (geofence.shape === 'custom' && geofence.points && geofence.points.length > 0) {
            return isPointInPolygon(point, geofence.points);
        }

        return false;
    };

    const getDistanceInMeters = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
        const R = 6371e3;
        const lat1Rad = (lat1 * Math.PI) / 180;
        const lat2Rad = (lat2 * Math.PI) / 180;
        const deltaLat = ((lat2 - lat1) * Math.PI) / 180;
        const deltaLng = ((lng2 - lng1) * Math.PI) / 180;

        const a = Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) + Math.cos(lat1Rad) * Math.cos(lat2Rad) * Math.sin(deltaLng / 2) * Math.sin(deltaLng / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        return R * c;
    };

    const isPointInPolygon = (point: { lat: number; lng: number }, polygon: { lat: number; lng: number }[]): boolean => {
        let inside = false;
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
            const xi = polygon[i].lat,
                yi = polygon[i].lng;
            const xj = polygon[j].lat,
                yj = polygon[j].lng;

            const intersect = yi > point.lng !== yj > point.lng && point.lat < ((xj - xi) * (point.lng - yi)) / (yj - yi) + xi;
            if (intersect) inside = !inside;
        }
        return inside;
    };

    const getGeofencesForEquipment = (eq: Equipment): Geofence[] => {
        return geofences.filter(g => isPointInGeofence({ lat: eq.lat, lng: eq.lng }, g));
    };

    const getPolygonPath = (lat: number, lng: number, shape: 'triangle' | 'hexagon' | 'square', radiusMeters: number) => {
        const radiusInDegrees = radiusMeters / 111320;
        const points: { lat: number; lng: number }[] = [];
        const lngAdjustment = Math.cos((lat * Math.PI) / 180);

        let numSides = 6; // hexagon default
        if (shape === 'triangle') numSides = 3;
        if (shape === 'square') numSides = 4;

        // Rotate square to upright
        const angleOffset = shape === 'square' ? Math.PI / 4 : -Math.PI / 2;

        for (let i = 0; i < numSides; i++) {
            const angle = (i * 2 * Math.PI) / numSides + angleOffset;
            points.push({
                lat: lat + radiusInDegrees * Math.cos(angle),
                lng: lng + (radiusInDegrees * Math.sin(angle)) / lngAdjustment,
            });
        }

        return points;
    };

    // -----------------------------
    // Render
    // -----------------------------
    return (
        <div className="flex min-h-screen flex-col bg-zinc-50 dark:bg-gray-900">
            <header className="w-full bg-white dark:bg-gray-800 shadow p-4 flex justify-between items-center">
                <h1 className="text-xl font-bold text-gray-900 dark:text-white">{title}</h1>
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Shape:</label>
                        <select
                            value={selectedShape}
                            onChange={e =>
                                setSelectedShape(e.target.value as 'circle' | 'triangle' | 'hexagon' | 'square' | 'custom')
                            }
                            className="px-3 py-2 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white font-medium"
                        >
                            <option value="circle">Circle</option>
                            <option value="triangle">Triangle</option>
                            <option value="hexagon">Hexagon</option>
                            <option value="square">Square</option>
                            <option value="custom">Custom Polygon</option>
                        </select>
                    </div>

                    {selectedShape !== 'custom' && (
                        <div className="flex items-center gap-2">
                            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Radius (m):</label>
                            <input
                                type="text"
                                value={selectedRadius}
                                onChange={e => {
                                    const value = e.target.value;
                                    if (value === '') return setSelectedRadius('');
                                    if (/^\d+$/.test(value)) setSelectedRadius(value);
                                }}
                                onBlur={() => {
                                    const num = parseInt(selectedRadius);
                                    if (isNaN(num)) setSelectedRadius('500');
                                    else setSelectedRadius(String(Math.min(Math.max(num, 50), 10000)));
                                }}
                                className="px-3 py-2 w-24 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white font-medium"
                            />
                        </div>
                    )}

                    <button
                        className={`px-4 py-2 rounded font-semibold transition-colors ${
                            selectedShape === 'custom'
                                ? selectingCustom
                                    ? 'bg-red-500 text-white hover:bg-red-600'
                                    : 'bg-blue-500 text-white hover:bg-blue-600'
                                : selecting
                                ? 'bg-red-500 text-white hover:bg-red-600'
                                : 'bg-blue-500 text-white hover:bg-blue-600'
                        }`}
                        onClick={toggleSelecting}
                    >
                        {selectedShape === 'custom'
                            ? selectingCustom
                                ? 'Cancel Polygon'
                                : 'Select Custom Polygon'
                            : selecting
                            ? 'Cancel Selection'
                            : 'Select Coordinates'}
                    </button>

                    {selectingCustom && (
                        <>
                            <button
                                className="px-4 py-2 rounded bg-green-500 text-white hover:bg-green-600 transition-colors"
                                onClick={finishCustomPolygon}
                            >
                                Finish Polygon
                            </button>
                            <button
                                className="px-4 py-2 rounded bg-yellow-500 text-white hover:bg-yellow-600 transition-colors"
                                onClick={undoLastPoint}
                            >
                                Undo Last Point
                            </button>
                        </>
                    )}

                    <button
                        className={`px-4 py-2 rounded font-semibold transition-colors ${
                            addingEquipment
                                ? 'bg-red-500 text-white hover:bg-red-600'
                                : 'bg-purple-500 text-white hover:bg-purple-600'
                        }`}
                        onClick={() => setAddingEquipment(prev => !prev)}
                    >
                        {addingEquipment ? 'Cancel Equipment' : 'Add Equipment'}
                    </button>
                </div>
            </header>

            <main className="flex-1 p-6 space-y-6">
                {children}

                <div className="bg-white dark:bg-gray-800 rounded shadow p-4">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Geofencing Map</h2>

                    {isLoaded ? (
                        <GoogleMap
                            key={geofences.map(g => g.id).join('-')}
                            mapContainerStyle={mapContainerStyle}
                            center={mapCenter}
                            zoom={17}
                            onClick={handleMapClick}
                            options={{
                                streetViewControl: false,
                                mapTypeControl: false,
                                draggableCursor: selecting || selectingCustom || addingEquipment ? 'crosshair' : undefined,
                                gestureHandling: 'greedy',
                                clickableIcons: !(selecting || selectingCustom || addingEquipment),
                            }}
                        >
                            {geofences.map(geofence => (
                                <div key={geofence.id}>
                                    {geofence.shape === 'circle' && geofence.lat !== undefined && geofence.lng !== undefined && geofence.radius !== undefined && (
                                        <Circle
                                            center={{ lat: geofence.lat, lng: geofence.lng }}
                                            radius={geofence.radius}
                                            options={{
                                                ...circleOptions,
                                                fillColor: geofence.fillColor,
                                                strokeColor: geofence.strokeColor,
                                            }}
                                        />
                                    )}

                                    {['triangle', 'hexagon', 'square'].includes(geofence.shape) &&
                                        geofence.lat !== undefined &&
                                        geofence.lng !== undefined &&
                                        geofence.radius !== undefined && (
                                            <Polygon
                                                paths={getPolygonPath(
                                                    geofence.lat,
                                                    geofence.lng,
                                                    geofence.shape as 'triangle' | 'hexagon' | 'square',
                                                    geofence.radius
                                                )}
                                                options={{
                                                    ...polygonOptions,
                                                    fillColor: geofence.fillColor,
                                                    strokeColor: geofence.strokeColor,
                                                }}
                                            />
                                        )}

                                    {geofence.shape === 'custom' && geofence.points && geofence.points.length > 0 && (
                                        <Polygon
                                            paths={geofence.points}
                                            options={{
                                                ...polygonOptions,
                                                fillColor: geofence.fillColor,
                                                strokeColor: geofence.strokeColor,
                                            }}
                                        />
                                    )}
                                </div>
                            ))}

                            {/* Live preview while drawing custom polygon */}
                            {selectingCustom && customPolygonPoints.length > 0 && (
                                <>
                                    <Polygon paths={customPolygonPoints} options={{ ...polygonOptions, strokeColor: 'red' }} />
                                    {customPolygonPoints.map((point, idx) => (
                                        <Marker
                                            key={`dot-${idx}`}
                                            position={point}
                                            icon={{
                                                path: google.maps.SymbolPath.CIRCLE,
                                                scale: 4,
                                                fillColor: 'red',
                                                fillOpacity: 1,
                                                strokeWeight: 0,
                                            }}
                                        />
                                    ))}
                                </>
                            )}

                            {/* Equipment markers */}
                            {equipment.map(eq => {
                                const inGeofences = getGeofencesForEquipment(eq);
                                const isInside = inGeofences.length > 0;
                                return (
                                    <Marker
                                        key={eq.id}
                                        position={{ lat: eq.lat, lng: eq.lng }}
                                        icon={{
                                            path: google.maps.SymbolPath.CIRCLE,
                                            scale: 8,
                                            fillColor: isInside ? '#34A853' : '#EA4335',
                                            fillOpacity: 1,
                                            strokeColor: 'white',
                                            strokeWeight: 2,
                                        }}
                                        title={eq.name}
                                    />
                                );
                            })}
                        </GoogleMap>
                    ) : (
                        <div className="flex items-center justify-center h-[500px] text-gray-700 dark:text-gray-300">
                            Loading Map...
                        </div>
                    )}

                    {selecting && selectedShape !== 'custom' && (
                        <div className="mt-3 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded text-blue-700 dark:text-blue-300 font-medium">
                            Click on the map to add a new {selectedShape} geofence
                        </div>
                    )}

                    {addingEquipment && (
                        <div className="mt-3 p-3 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded text-purple-700 dark:text-purple-300 font-medium">
                            Click on the map to add equipment
                        </div>
                    )}

                    {geofences.length > 0 && (
                        <div className="mt-4 space-y-2">
                            <h3 className="text-md font-semibold text-gray-900 dark:text-white">
                                Geofences ({geofences.length})
                            </h3>
                            <div className="space-y-2 max-h-64 overflow-y-auto">
                                {geofences.map(g => (
                                    <div
                                        key={g.id}
                                        className="flex flex-col p-3 bg-gray-100 dark:bg-gray-700 rounded hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
                                    >
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3 flex-1">
                                                <span className="px-2 py-1 text-xs font-semibold rounded bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 capitalize">
                                                    {g.shape}
                                                </span>
                                                {g.lat !== undefined && g.lng !== undefined && (
                                                    <span className="text-gray-900 dark:text-gray-100 font-mono text-sm">
                                                        {g.lat.toFixed(6)}, {g.lng.toFixed(6)}
                                                    </span>
                                                )}
                                                {g.radius !== undefined && (
                                                    <span className="text-sm text-gray-700 dark:text-gray-300">
                                                        Radius: <span className="font-mono">{g.radius} m</span>
                                                    </span>
                                                )}
                                                {g.shape === 'custom' && g.points && (
                                                    <span className="text-sm text-gray-700 dark:text-gray-300">
                                                        Points: {g.points.length}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2">
                                                {g.shape === 'custom' && g.points && (
                                                    <button
                                                        className="px-3 py-1 text-sm bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
                                                        onClick={() => toggleCoordinatesDisplay(g.id)}
                                                        aria-label="Toggle coordinates display"
                                                    >
                                                        {g.showCoordinates ? 'Hide' : 'Show'} Coordinates
                                                    </button>
                                                )}
                                                <button
                                                    className="px-3 py-1 text-sm bg-red-500 text-white rounded hover:bg-red-600 transition-colors"
                                                    onClick={() => handleDeleteGeofence(g.id)}
                                                    aria-label={`Delete ${g.shape} geofence`}
                                                >
                                                    Delete
                                                </button>
                                            </div>
                                        </div>

                                        {/* Color selector */}
                                        <div className="flex items-center gap-1 mt-2">
                                            {colorOptions.map((c, idx) => (
                                                <button
                                                    key={idx}
                                                    className="w-6 h-6 rounded-full border border-gray-300"
                                                    style={{ backgroundColor: c.stroke }}
                                                    onClick={() => {
                                                        setGeofences(prev =>
                                                            prev.map(f =>
                                                                f.id === g.id
                                                                    ? { ...f, strokeColor: c.stroke, fillColor: c.fill }
                                                                    : f
                                                            )
                                                        );
                                                    }}
                                                />
                                            ))}
                                        </div>

                                        {/* Equipment inside this geofence */}
                                        {(() => {
                                            const equipmentInside = equipment.filter(eq => isPointInGeofence({ lat: eq.lat, lng: eq.lng }, g));
                                            if (equipmentInside.length > 0) {
                                                return (
                                                    <div className="mt-3 p-3 bg-green-50 dark:bg-green-900/20 rounded border border-green-200 dark:border-green-800">
                                                        <h4 className="text-sm font-semibold text-green-900 dark:text-green-100 mb-2">
                                                            Equipment Inside ({equipmentInside.length})
                                                        </h4>
                                                        <div className="space-y-1">
                                                            {equipmentInside.map(eq => (
                                                                <div
                                                                    key={eq.id}
                                                                    className="text-xs text-green-700 dark:text-green-300 p-2 bg-white dark:bg-gray-800 rounded"
                                                                >
                                                                    {eq.name}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                );
                                            }
                                            return null;
                                        })()}

                                        {/* Coordinates dropdown for custom polygons */}
                                        {g.shape === 'custom' && g.showCoordinates && g.points && (
                                            <div className="mt-3 p-3 bg-white dark:bg-gray-800 rounded border border-gray-300 dark:border-gray-600">
                                                <h4 className="text-sm font-semibold text-gray-900 dark:text-white mb-2">
                                                    Polygon Coordinates
                                                </h4>
                                                <div className="max-h-40 overflow-y-auto space-y-1">
                                                    {g.points.map((point, idx) => (
                                                        <div
                                                            key={idx}
                                                            className="text-xs font-mono text-gray-700 dark:text-gray-300 p-2 bg-gray-50 dark:bg-gray-700 rounded"
                                                        >
                                                            <span className="text-gray-500 dark:text-gray-400">Point {idx + 1}:</span>{' '}
                                                            {point.lat.toFixed(6)}, {point.lng.toFixed(6)}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {equipment.length > 0 && (
                        <div className="mt-4 space-y-2">
                            <h3 className="text-md font-semibold text-gray-900 dark:text-white">
                                Equipment ({equipment.length})
                            </h3>
                            <div className="space-y-2 max-h-64 overflow-y-auto">
                                {equipment.map(eq => {
                                    const inGeofences = getGeofencesForEquipment(eq);
                                    const isInside = inGeofences.length > 0;
                                    return (
                                        <div
                                            key={eq.id}
                                            className="flex items-center justify-between p-3 bg-gray-100 dark:bg-gray-700 rounded hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
                                        >
                                            <div className="flex items-center gap-3 flex-1">
                                                <div
                                                    className="w-4 h-4 rounded-full"
                                                    style={{ backgroundColor: isInside ? '#34A853' : '#EA4335' }}
                                                />
                                                <input
                                                    type="text"
                                                    value={eq.name}
                                                    onChange={(e) => handleRenameEquipment(eq.id, e.target.value)}
                                                    className="font-semibold text-gray-900 dark:text-gray-100 bg-transparent border-b border-transparent hover:border-gray-400 focus:border-blue-500 focus:outline-none px-1"
                                                />
                                                <span className="text-gray-700 dark:text-gray-300 font-mono text-sm">
                                                    {eq.lat.toFixed(6)}, {eq.lng.toFixed(6)}
                                                </span>
                                                {isInside && (
                                                    <span className="text-xs px-2 py-1 bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 rounded">
                                                        Inside {inGeofences.length} geofence{inGeofences.length > 1 ? 's' : ''}
                                                    </span>
                                                )}
                                                {!isInside && (
                                                    <span className="text-xs px-2 py-1 bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-300 rounded">
                                                        Outside all geofences
                                                    </span>
                                                )}
                                            </div>
                                            <button
                                                className="px-3 py-1 text-sm bg-red-500 text-white rounded hover:bg-red-600 transition-colors"
                                                onClick={() => handleDeleteEquipment(eq.id)}
                                                aria-label={`Delete ${eq.name}`}
                                            >
                                                Delete
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}