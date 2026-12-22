import type { MouseEventHandler } from "react";

import { EnlaceCotizar } from "./enlace-cotizar";

interface EncabezadoProps {
  volver?: { href: string; texto: string; onClick?: MouseEventHandler<HTMLAnchorElement>; deshabilitado?: boolean };
  titulo: string;
}

// «‹ Volver» y título de las pantallas del flujo de cotización (Figma, 13/18 y H2).
export function Encabezado({ volver, titulo }: EncabezadoProps) {
  return (
    <>
      {volver && <EnlaceCotizar {...volver} />}
      <h1 className="font-sans text-xl font-semibold leading-7 tracking-tight text-title lg:text-[26px] lg:leading-[34px]">
        {titulo}
      </h1>
    </>
  );
}
