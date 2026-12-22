import Link from "next/link";
import type { MouseEventHandler } from "react";

import { cn } from "../../lib/cn";

interface EnlaceCotizarProps {
  href: string;
  texto: string;
  // Para lectores de pantalla, cuando el texto visible se repite en la pantalla.
  etiqueta?: string;
  deshabilitado?: boolean;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  className?: string;
}

const CLASE = "text-[13px] font-medium leading-[18px]";

// Enlace de las pantallas del flujo de cotización (Figma, 13/18). Un `<a>` no se puede deshabilitar: deshabilitado es
// un enlace sin destino, que no se puede seguir ni enfocar.
export function EnlaceCotizar({ href, texto, etiqueta, deshabilitado = false, onClick, className }: EnlaceCotizarProps) {
  if (deshabilitado) {
    return (
      <span role="link" aria-disabled="true" aria-label={etiqueta} className={cn(CLASE, "text-disabled-fg", className)}>
        {texto}
      </span>
    );
  }
  return (
    <Link href={href} onClick={onClick} aria-label={etiqueta} className={cn(CLASE, "text-link", className)}>
      {texto}
    </Link>
  );
}
