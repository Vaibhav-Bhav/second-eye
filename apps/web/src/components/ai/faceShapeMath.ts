export interface LandmarkPoint {
  x: number;
  y: number;
  z?: number;
}

export type FaceShape = 'Heart' | 'Oblong' | 'Oval' | 'Round' | 'Square';

export interface FaceAnalysisResult {
  shape: FaceShape;
  confidence: number;
  ratios: {
    aspectRatio: number;
    jawToCheekRatio: number;
    foreheadToCheekRatio: number;
    jawToForeheadRatio: number;
  };
  recommendation: string[];
}

const LANDMARKS = {
  topForehead: 10,
  bottomChin: 152,
  leftCheek: 234,
  rightCheek: 454,
  leftJaw: 132,
  rightJaw: 361,
  leftForehead: 103,
  rightForehead: 332,
} as const;

export const SHAPE_CENTROIDS: Record<
  FaceShape,
  {
    mean: {
      aspectRatio: number;
      jawToCheekRatio: number;
      foreheadToCheekRatio: number;
      jawToForeheadRatio: number;
    };
    sigma: {
      aspectRatio: number;
      jawToCheekRatio: number;
      foreheadToCheekRatio: number;
      jawToForeheadRatio: number;
    };
  }
> = {
  Heart: {
    mean: {
      aspectRatio: 1.1951,
      jawToCheekRatio: 0.9423,
      foreheadToCheekRatio: 0.7362,
      jawToForeheadRatio: 1.2809,
    },
    sigma: {
      aspectRatio: 0.0356,
      jawToCheekRatio: 0.0138,
      foreheadToCheekRatio: 0.0182,
      jawToForeheadRatio: 0.0437,
    },
  },
  Oblong: {
    mean: {
      aspectRatio: 1.2517,
      jawToCheekRatio: 0.9433,
      foreheadToCheekRatio: 0.7287,
      jawToForeheadRatio: 1.2975,
    },
    sigma: {
      aspectRatio: 0.0497,
      jawToCheekRatio: 0.0163,
      foreheadToCheekRatio: 0.0319,
      jawToForeheadRatio: 0.0731,
    },
  },
  Oval: {
    mean: {
      aspectRatio: 1.1979,
      jawToCheekRatio: 0.9387,
      foreheadToCheekRatio: 0.733,
      jawToForeheadRatio: 1.2829,
    },
    sigma: {
      aspectRatio: 0.0397,
      jawToCheekRatio: 0.0127,
      foreheadToCheekRatio: 0.0269,
      jawToForeheadRatio: 0.0592,
    },
  },
  Round: {
    mean: {
      aspectRatio: 1.142,
      jawToCheekRatio: 0.9398,
      foreheadToCheekRatio: 0.7305,
      jawToForeheadRatio: 1.2883,
    },
    sigma: {
      aspectRatio: 0.0384,
      jawToCheekRatio: 0.015,
      foreheadToCheekRatio: 0.0236,
      jawToForeheadRatio: 0.0577,
    },
  },
  Square: {
    mean: {
      aspectRatio: 1.1585,
      jawToCheekRatio: 0.9547,
      foreheadToCheekRatio: 0.7077,
      jawToForeheadRatio: 1.3523,
    },
    sigma: {
      aspectRatio: 0.0384,
      jawToCheekRatio: 0.0142,
      foreheadToCheekRatio: 0.0315,
      jawToForeheadRatio: 0.0782,
    },
  },
};

export const FRAME_RECOMMENDATIONS: Record<FaceShape, string[]> = {
  Heart: ['Rectangle', 'Round', 'Aviator', 'Wayfarer'],
  Oblong: ['Round', 'Square', 'Aviator', 'Wayfarer'],
  Oval: ['Rectangle', 'Round', 'Square', 'Aviator', 'Cat Eye'],
  Round: ['Rectangle', 'Square', 'Wayfarer', 'Cat Eye'],
  Square: ['Round', 'Oval', 'Aviator', 'Cat Eye'],
};

// 1. Un-normalize coordinates using image dimensions
function euclideanDist(p1: LandmarkPoint, p2: LandmarkPoint, w: number, h: number): number {
  const dx = (p1.x * w) - (p2.x * w);
  const dy = (p1.y * h) - (p2.y * h);
  return Math.sqrt(dx * dx + dy * dy);
}

export function analyzeFaceShape(
  landmarks: LandmarkPoint[],
  _rawResult?: unknown,
  imgWidth: number = 1,
  imgHeight: number = 1
): FaceAnalysisResult {
  if (!landmarks || landmarks.length < 468) {
    return {
      shape: 'Oval',
      confidence: 50,
      ratios: { aspectRatio: 1.2, jawToCheekRatio: 0.94, foreheadToCheekRatio: 0.73, jawToForeheadRatio: 1.28 },
      recommendation: FRAME_RECOMMENDATIONS['Oval'],
    };
  }

  // Calculate physical distances
  const faceLength = euclideanDist(landmarks[LANDMARKS.topForehead], landmarks[LANDMARKS.bottomChin], imgWidth, imgHeight);
  const cheekWidth = euclideanDist(landmarks[LANDMARKS.leftCheek], landmarks[LANDMARKS.rightCheek], imgWidth, imgHeight);
  const jawWidth = euclideanDist(landmarks[LANDMARKS.leftJaw], landmarks[LANDMARKS.rightJaw], imgWidth, imgHeight);
  const foreheadWidth = euclideanDist(landmarks[LANDMARKS.leftForehead], landmarks[LANDMARKS.rightForehead], imgWidth, imgHeight);

  const safeCheek = cheekWidth > 0 ? cheekWidth : 0.001;
  const safeForehead = foreheadWidth > 0 ? foreheadWidth : 0.001;

  const currentRatios = {
    aspectRatio: Number((faceLength / safeCheek).toFixed(4)),
    jawToCheekRatio: Number((jawWidth / safeCheek).toFixed(4)),
    foreheadToCheekRatio: Number((foreheadWidth / safeCheek).toFixed(4)),
    jawToForeheadRatio: Number((jawWidth / safeForehead).toFixed(4)),
  };

  const shapes = Object.keys(SHAPE_CENTROIDS) as FaceShape[];
  const scores: { shape: FaceShape; distance: number }[] = [];

  // 2. Weighted Euclidean Distance
  const weights = {
    aspect: 3.0,
    jawCheek: 1.5,
    foreCheek: 1.0,
    jawFore: 1.0,
  };

  for (const shape of shapes) {
    const { mean } = SHAPE_CENTROIDS[shape];

    const dAspect = Math.pow(currentRatios.aspectRatio - mean.aspectRatio, 2) * weights.aspect;
    const dJawCheek = Math.pow(currentRatios.jawToCheekRatio - mean.jawToCheekRatio, 2) * weights.jawCheek;
    const dForeCheek = Math.pow(currentRatios.foreheadToCheekRatio - mean.foreheadToCheekRatio, 2) * weights.foreCheek;
    const dJawFore = Math.pow(currentRatios.jawToForeheadRatio - mean.jawToForeheadRatio, 2) * weights.jawFore;

    const distance = Math.sqrt(dAspect + dJawCheek + dForeCheek + dJawFore);
    scores.push({ shape, distance });
  }

  scores.sort((a, b) => a.distance - b.distance);
  const bestMatch = scores[0];

  // Softmax Confidence
  const temperature = 0.5; // Adjusted to spread confidence percentages nicely
  const expScores = scores.map((s) => Math.exp(-s.distance / temperature));
  const sumExp = expScores.reduce((acc, val) => acc + val, 0);
  const bestConfidence = Math.min(99, Math.max(65, Math.round((expScores[0] / sumExp) * 100)));

  return {
    shape: bestMatch.shape,
    confidence: bestConfidence,
    ratios: currentRatios,
    recommendation: FRAME_RECOMMENDATIONS[bestMatch.shape] || ['Rectangle', 'Round', 'Square'],
  };
} 