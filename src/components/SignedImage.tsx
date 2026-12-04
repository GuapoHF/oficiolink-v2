import React, { useEffect, useState } from 'react';
import { signedUrl } from '../services/api';
import { SafeImage } from './ui';

/** Imagen de un bucket PRIVADO: pide una URL firmada de corta duración. */
export const SignedImage: React.FC<{
  bucket: 'identity-docs' | 'request-photos';
  path?: string;
  alt: string;
  className?: string;
  onOpen?: (url: string) => void;
}> = ({ bucket, path, alt, className = '', onOpen }) => {
  const [url, setUrl] = useState<string | undefined>();
  useEffect(() => {
    let active = true;
    setUrl(undefined);
    if (!path) return;
    signedUrl(bucket, path, 600).then((u) => active && setUrl(u ?? undefined));
    return () => {
      active = false;
    };
  }, [bucket, path]);
  const img = <SafeImage src={url} alt={alt} fallbackLabel={url || !path ? undefined : 'Cargando…'} className={className} />;
  return url && onOpen ? (
    <button type="button" onClick={() => onOpen(url)} className="block w-full" aria-label={`Ampliar: ${alt}`}>{img}</button>
  ) : img;
};
