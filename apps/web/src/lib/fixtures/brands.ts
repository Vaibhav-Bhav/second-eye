import type { Brand } from '@secondeye/types';

// Matches 0001_seed.sql + 0003_mock_catalog.sql brands
export const fixtureBrands: Brand[] = [
  { id: 'brand-secondeye', brandName: 'SecondEye', logoUrl: undefined, isActive: true },
  { id: 'brand-titan', brandName: 'Titan Eyeplus', logoUrl: undefined, isActive: true },
  { id: 'brand-fastrack', brandName: 'Fastrack', logoUrl: undefined, isActive: true },
  { id: 'brand-vogue', brandName: 'Vogue Eyewear', logoUrl: undefined, isActive: true },
  { id: 'brand-idee', brandName: 'IDEE', logoUrl: undefined, isActive: true },
  { id: 'brand-johnjacobs', brandName: 'John Jacobs', logoUrl: undefined, isActive: true },
];
