/**
 * faceShapeMath.ts
 *
 * A utility module for calculating facial geometry from MediaPipe landmarks.
 * Implements feature extraction, pose normalization checks, and classification via Softmax.
 */

import { FaceLandmarkerResult } from '@mediapipe/tasks-vision';

// --- Types & Interfaces ---

/** Standard 3D Landmark coordinate returned by MediaPipe */
export interface LandmarkPoint {
    x: number;
    y: number;
    z?: number; // Optional Z-depth in MediaPipe results (unused for shape math — see getDistance)
}

/** A normalized feature vector for classification */
interface FeatureVector {
    aspectRatio: number;       // Length / Cheek Width
    jawToCheekRatio: number;   // Jaw Width / Cheek Width
    foreheadToCheekRatio: number;
    chinToJawRatio: number;    // Chin Width / Jaw Width
    gonialAngleDegrees: number; // Angle at the jaw hinge
}

/** The final output of the analysis */
export interface FaceAnalysisResult {
    shape: string | 'Unknown';
    confidence: number;       // returned as a 0-100 integer
    featureVector: FeatureVector;
    recommendation: string[]; // Array of frame shapes recommended
    error?: string;           // Error if quality gates failed
}

// --- Mathematical Helpers ---

/**
 * Calculates Euclidean distance between two landmark points, in PIXEL space.
 *
 * MediaPipe landmarks are normalized to [0, 1] relative to image width/height
 * independently. If you diff two normalized x/y pairs directly, a portrait
 * (e.g. 3:4) photo silently stretches the vertical axis relative to the
 * horizontal one, distorting every ratio downstream. We fix that by scaling
 * x by the true image width and y by the true image height before diffing,
 * which puts both axes back into the same real-world unit (pixels).
 *
 * We deliberately ignore z. MediaPipe's z is a rough relative-depth
 * estimate, not calibrated to the same scale as x/y in pixels — mixing it
 * into a 2D geometric ratio (face width, jaw width, etc.) just adds noise,
 * it doesn't add signal for a frontal face-shape classifier.
 */
const getDistance = (p1: LandmarkPoint, p2: LandmarkPoint, imgWidth: number, imgHeight: number): number => {
    const dx = (p1.x - p2.x) * imgWidth;
    const dy = (p1.y - p2.y) * imgHeight;
    return Math.sqrt(dx * dx + dy * dy);
};

/**
 * Calculates the angle at point 'b' formed by line segments a-b and b-c, in degrees.
 * Uses the Law of Cosines. Distances must be in a consistent unit (pixels), so this
 * also takes image dimensions and forwards them to getDistance.
 */
const getAngle = (a: LandmarkPoint, b: LandmarkPoint, c: LandmarkPoint, imgWidth: number, imgHeight: number): number => {
    const ab = getDistance(a, b, imgWidth, imgHeight);
    const bc = getDistance(b, c, imgWidth, imgHeight);
    const ac = getDistance(a, c, imgWidth, imgHeight);

    // Avoid division by zero or invalid triangles
    if (ab === 0 || bc === 0) return 90;

    const cosTheta = (ab * ab + bc * bc - ac * ac) / (2 * ab * bc);
    const angleRad = Math.acos(Math.min(1, Math.max(-1, cosTheta)));
    return (angleRad * 180) / Math.PI; // Return degrees
};

/**
 * Extracts approximate rotation (Yaw/Pitch/Roll) from the MediaPipe Rotation Matrix.
 * This is an approximation based on Tait-Bryan decomposition assumptions.
 * Note: MediaPipe matrix conventions may vary, so this is a heuristic extraction.
 */
const extractRotationAngles = (matrix: number[] | Float32Array | any): { pitch: number; yaw: number; roll: number } => {
    // MediaPipe returns a flat 16-element array (column-major 4x4 matrix)
    // R00=0, R10=1, R20=2, R01=4, R11=5, R21=6, R02=8, R12=9, R22=10
    if (!matrix || matrix.length < 16) return { pitch: 0, yaw: 0, roll: 0 };

    const pitch = Math.atan2(matrix[6], matrix[10]);
    const yaw = Math.asin(Math.max(-1, Math.min(1, -matrix[2])));
    const roll = Math.atan2(matrix[1], matrix[0]);

    return {
        pitch: (pitch * 180) / Math.PI,
        yaw: (yaw * 180) / Math.PI,
        roll: (roll * 180) / Math.PI
    };
};

// --- The Shape Classification Logic ---

/**
 * Heuristic thresholds.
 * WARNING: These values are currently based on optical industry rules of thumb, NOT a fitted dataset.
 * They will need to be tuned by refitting against a ground-truth labeled dataset before launch.
 */
const SHAPE_CENTROIDS: Record<string, {
    aspectRatio: number;
    jawToCheekRatio: number;
    foreheadToCheekRatio: number;
    chinToJawRatio: number;
    gonialAngleDegrees: number;
}> = {
    'Diamond': { aspectRatio: 1.168, jawToCheekRatio: 0.779, foreheadToCheekRatio: 0.734, chinToJawRatio: 0.232, gonialAngleDegrees: 112.7 },
    'Heart': { aspectRatio: 1.144, jawToCheekRatio: 0.797, foreheadToCheekRatio: 0.727, chinToJawRatio: 0.218, gonialAngleDegrees: 108.6 },
    'Square': { aspectRatio: 1.195, jawToCheekRatio: 0.828, foreheadToCheekRatio: 0.713, chinToJawRatio: 0.216, gonialAngleDegrees: 122.1 },
    'Oval': { aspectRatio: 1.225, jawToCheekRatio: 0.813, foreheadToCheekRatio: 0.667, chinToJawRatio: 0.231, gonialAngleDegrees: 112.4 },
    'Rectangle': { aspectRatio: 1.191, jawToCheekRatio: 0.830, foreheadToCheekRatio: 0.707, chinToJawRatio: 0.227, gonialAngleDegrees: 121.9 },
    'Round': { aspectRatio: 1.0, jawToCheekRatio: 0.92, foreheadToCheekRatio: 0.95, chinToJawRatio: 0.48, gonialAngleDegrees: 130 }, // UNVALIDATED, see note above
};

const FRAME_RECOMMENDATIONS: Record<string, string[]> = {
    'Round': ['Rectangle', 'Square', 'Geometric', 'Wayfarer'],
    'Square': ['Round', 'Oval', 'Aviator', 'Cat Eye'],
    'Oval': ['Rectangle', 'Square', 'Aviator', 'Round'], // The "Universal" shape
    'Rectangle': ['Round', 'Oval', 'Aviator'],
    'Heart': ['Oval', 'Round', 'Wayfarer', 'Rimless'],
    'Diamond': ['Oval', 'Cat Eye', 'Rimless'],
};

const FEATURE_SCALES: FeatureVector = {
    aspectRatio: 0.06,
    jawToCheekRatio: 0.04,
    foreheadToCheekRatio: 0.04,
    chinToJawRatio: 0.03,
    gonialAngleDegrees: 6,
};

/** Softmax temperature. Lower = sharper/more confident, higher = flatter. Tune against real labeled data. */
const SOFTMAX_TEMPERATURE = 0.15;

/**
 * Main Analysis Function.
 */
export const analyzeFaceShape = (
    landmarks: LandmarkPoint[],
    result: FaceLandmarkerResult,
    imgWidth: number,
    imgHeight: number
): FaceAnalysisResult => {
    // 1. Extract Quality Data safely
    const faceMatrices = result.facialTransformationMatrixes || [];

    if (faceMatrices.length > 0 && faceMatrices[0].data && faceMatrices[0].data.length === 16) {
        const { roll, pitch } = extractRotationAngles(faceMatrices[0].data);

        // QUALITY GATE
        if (Math.abs(roll) > 20 || Math.abs(pitch) > 30) {
            return {
                shape: 'Unknown',
                confidence: 0,
                featureVector: {} as any,
                recommendation: [],
                error: 'Face pose too extreme. Please look straight at the camera.'
            };
        }
    }

    if (!imgWidth || !imgHeight) {
        return {
            shape: 'Unknown',
            confidence: 0,
            featureVector: {} as any,
            recommendation: [],
            error: 'Missing image dimensions — cannot compute reliable geometry.'
        };
    }

    // 2. Calculate Feature Vector (Geometric Extraction)
    const l = { x: landmarks[10].x, y: landmarks[10].y }; // Top Forehead
    const b = { x: landmarks[152].x, y: landmarks[152].y }; // Chin Tip
    const wLeft = { x: landmarks[234].x, y: landmarks[234].y }; // Left Cheekbone
    const wRight = { x: landmarks[454].x, y: landmarks[454].y }; // Right Cheekbone

    // Forehead width (Top of ears roughly)
    const fLeft = { x: landmarks[103].x, y: landmarks[103].y };
    const fRight = { x: landmarks[332].x, y: landmarks[332].y };

    // Jaw Width (Gonial angles)
    const jLeft = { x: landmarks[172].x, y: landmarks[172].y };
    const jRight = { x: landmarks[397].x, y: landmarks[397].y };

    // Chin width (Point of chin to base)
    const cLeft = { x: landmarks[148].x, y: landmarks[148].y };
    const cRight = { x: landmarks[377].x, y: landmarks[377].y };

    // Calculate Distances (all in pixel space, via imgWidth/imgHeight scaling)
    const faceLength = getDistance(l, b, imgWidth, imgHeight);
    const faceWidthCheek = getDistance(wLeft, wRight, imgWidth, imgHeight);
    const faceWidthForehead = getDistance(fLeft, fRight, imgWidth, imgHeight);
    const faceWidthJaw = getDistance(jLeft, jRight, imgWidth, imgHeight);
    const faceWidthChin = getDistance(cLeft, cRight, imgWidth, imgHeight);

    // Calculate Ratios
    const aspectRatio = faceLength / faceWidthCheek;
    const jawToCheekRatio = faceWidthJaw / faceWidthCheek;
    const foreheadToCheekRatio = faceWidthForehead / faceWidthCheek;
    const chinToJawRatio = faceWidthChin / faceWidthJaw;

    // Gonial Angle at the jaw hinge, using jaw-left -> chin-tip -> jaw-right
    const gonialAngle = getAngle(jLeft, b, jRight, imgWidth, imgHeight);

    const featureVector: FeatureVector = {
        aspectRatio,
        jawToCheekRatio,
        foreheadToCheekRatio,
        chinToJawRatio,
        gonialAngleDegrees: Math.abs(gonialAngle) // Always positive angle magnitude
    };

    console.log("ACTUAL FACE FEATURE VECTOR:", featureVector);

    return calculateConfidenceAndClassify(featureVector);
};

/**
 * Softmax Classification against Centroids.
 *
 * Distance is a per-feature-normalized squared Euclidean distance (see
 * FEATURE_SCALES), so no single feature dominates purely because of its
 * numeric units. Softmax uses a fixed temperature rather than dividing by
 * the max distance in the batch — dividing by max-distance always forces
 * the spread of scores into a narrow, sample-dependent range regardless of
 * how well- or poorly-separated the classes actually are, which is why the
 * old version was stuck near a flat ~1/6 = 17-20% for 6 classes.
 */
const calculateConfidenceAndClassify = (vector: FeatureVector): FaceAnalysisResult => {
    const shapes: string[] = Object.keys(SHAPE_CENTROIDS);

    // Normalized squared distance to every centroid
    const distances: number[] = shapes.map((shape) => {
        const centroid = SHAPE_CENTROIDS[shape];

        let d = 0;
        d += Math.pow((vector.aspectRatio - centroid.aspectRatio) / FEATURE_SCALES.aspectRatio, 2);
        d += Math.pow((vector.jawToCheekRatio - centroid.jawToCheekRatio) / FEATURE_SCALES.jawToCheekRatio, 2);
        d += Math.pow((vector.foreheadToCheekRatio - centroid.foreheadToCheekRatio) / FEATURE_SCALES.foreheadToCheekRatio, 2);
        d += Math.pow((vector.chinToJawRatio - centroid.chinToJawRatio) / FEATURE_SCALES.chinToJawRatio, 2);
        d += Math.pow((vector.gonialAngleDegrees - centroid.gonialAngleDegrees) / FEATURE_SCALES.gonialAngleDegrees, 2);

        return d;
    });

    // Softmax over negative distance, fixed temperature (not batch-relative)
    const scores = distances.map(d => -d / SOFTMAX_TEMPERATURE);
    const maxScore = Math.max(...scores); // subtract max for numerical stability only — doesn't rescale spread
    const expValues = scores.map(s => Math.exp(s - maxScore));
    const sum = expValues.reduce((a, b) => a + b, 0);
    const probs = expValues.map(v => v / sum);

    // Find index of max probability
    let bestIndex = 0;
    let maxProb = -1;
    for (let i = 0; i < shapes.length; i++) {
        if (probs[i] > maxProb) {
            maxProb = probs[i];
            bestIndex = i;
        }
    }

    const topShape = shapes[bestIndex];

    return {
        shape: topShape,
        confidence: Math.round(maxProb * 100),
        featureVector: vector,
        recommendation: FRAME_RECOMMENDATIONS[topShape] || ['Round'],
        error: undefined
    };
};