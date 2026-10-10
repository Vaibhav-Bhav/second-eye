export interface UIProduct {
  id: string;
  name: string;
  brand: string;
  price: number;
  originalPrice: number;
  mrp?: number;
  discount: number;
  rating: number;
  reviewCount: number;
  frameWidth: string;
  faceWidth: string;
  colors: string[];
  category: string;
  gender: string;
  shape: string;
  tags: string[];
  imageUrl: string;
  _raw: any;
  defaultVariantId: string;
}
