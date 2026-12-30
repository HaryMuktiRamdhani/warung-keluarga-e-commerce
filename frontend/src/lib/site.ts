import site from '@/content/site.json';

export { site };

export const BRAND_NAME = 'Reefite';
export const BRAND_LOGO = '/reefite-icon.png';

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

export const waLink = (text?: string) => {
  const digits = site.whatsapp.replace(/\D/g, '');
  const number = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('8')
      ? `62${digits}`
      : digits;
  return `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
};