import { FaMapMarkedAlt, FaWhatsapp } from 'react-icons/fa';
import { site, waLink } from '@/lib/site';

export function MapSection() {
  return (
    <div className="overflow-hidden rounded-2xl bg-surface shadow-soft ring-1 ring-line">
      <iframe
        title={`Lokasi ${site.namaWarung}`}
        src={site.mapsEmbedUrl}
        className="h-80 w-full sm:h-96"
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
      <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display text-base font-semibold text-warung-ink">{site.alamat}</p>
          <p className="mt-1 text-sm text-warung-gray">Patokan: {site.patokan}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={site.mapsLink} target="_blank" rel="noopener noreferrer" className="btn-primary">
            <FaMapMarkedAlt /> Buka Google Maps
          </a>
          <a href={waLink()} target="_blank" rel="noopener noreferrer" className="btn-outline">
            <FaWhatsapp /> WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
