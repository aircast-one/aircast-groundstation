import { MODULES } from 'virtual:modules';

export const ModuleBanners = ({ className }: { className?: string }) => MODULES.map(({ name, Banner }) => (Banner !== null ? <Banner key={name} className={className} /> : null));
