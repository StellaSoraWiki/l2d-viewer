import { expect, test } from '@playwright/test';
import { gotoViewer } from './helpers';

test('applies custom background color and restores transparency with None', async ({ page }) => {
  const viewer = await gotoViewer(page);
  const options = viewer.getByRole('radiogroup', { name: 'Background' });
  const canvas = page.getByTestId('viewport').locator('canvas');
  const readPixel = () => canvas.evaluate((source: HTMLCanvasElement) => {
    const sample = document.createElement('canvas');
    sample.width = 1;
    sample.height = 1;
    const context = sample.getContext('2d')!;
    context.drawImage(source, 0, 0);
    return Array.from(context.getImageData(0, 0, 1, 1).data);
  });

  await options.getByRole('radio', { name: 'Blue', exact: true }).click();
  await expect.poll(readPixel).toEqual([0, 0, 255, 255]);

  await options.getByRole('radio', { name: 'Custom', exact: true }).click();
  const picker = viewer.getByLabel(/Custom background colou?r/);
  await picker.fill('#2468ac');
  await expect.poll(readPixel).toEqual([36, 104, 172, 255]);

  await options.getByRole('radio', { name: 'None', exact: true }).click();
  await expect(picker).toBeHidden();
  await expect.poll(readPixel).toEqual([0, 0, 0, 0]);

  await options.getByRole('radio', { name: 'Custom', exact: true }).click();
  await expect(picker).toHaveValue('#2468ac');
  await expect.poll(readPixel).toEqual([36, 104, 172, 255]);
});
