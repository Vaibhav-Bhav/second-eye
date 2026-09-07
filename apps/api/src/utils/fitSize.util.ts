export function calculateFitSize(frameSize: string | undefined | null): string {
  if (!frameSize) return 'Medium';

  try {
    // Expected format: "55-15-142" or similar
    // The first number is typically the lens width
    const parts = frameSize.split('-');
    if (parts.length === 0) return 'Medium';

    const lensWidth = parseInt(parts[0].trim(), 10);
    
    if (isNaN(lensWidth)) return 'Medium';
    
    if (lensWidth < 50) return 'Small';
    if (lensWidth >= 50 && lensWidth <= 54) return 'Medium';
    if (lensWidth > 54) return 'Large';

    return 'Medium';
  } catch (error) {
    return 'Medium';
  }
}
