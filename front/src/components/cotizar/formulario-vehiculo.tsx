"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import type { CatalogoVehiculos, VersionVehiculo } from "../../lib/cotizar/catalogo";
import type { VehiculoDecodificado } from "../../lib/cotizar/decodificador";
import { anioValido } from "../../lib/cotizar/normalizar";
import {
  formatearSumaAsegurada,
  LOCALIDAD_MAXIMA,
  NOMBRE_USO,
  resolverFormularioVehiculo,
  USOS,
  type ErroresVehiculo,
  type UsoVehiculo,
  type ValoresFormularioVehiculo,
} from "../../lib/cotizar/vehiculo";
import { BrandButton } from "../ui/brand-button";
import { claseCampo } from "../ui/field-style";
import { Interruptor } from "../ui/interruptor";
import { StatusBadge } from "../ui/status-badge";
import { TextField } from "../ui/text-field";
import { BuscadorVehiculo, type EstadoValorReferencia } from "./buscador-vehiculo";
import { useCotizacion } from "./cotizacion-provider";
import { Encabezado } from "./encabezado";

const BOTON = "h-9 text-[13px] lg:w-auto lg:px-4";

function anioParaBuscador(anioTexto: string, anioActual?: number): number | null {
  const limpio = anioTexto.trim();
  if (!/^\d{4}$/.test(limpio)) return null;
  const numero = Number(limpio);
  const hoy = anioActual !== undefined ? new Date(anioActual, 0, 1) : new Date();
  return anioValido(numero, hoy) ? numero : null;
}

function sumaReferencia(valor: string): string {
  const limpio = valor.trim();
  const numero = /^\d+$/.test(limpio) ? Number(limpio) : 0;
  return numero > 0 && Number.isSafeInteger(numero) ? formatearSumaAsegurada(numero) : "—";
}

function vistaSumaReferencia(
  estadoValor: EstadoValorReferencia | undefined,
  valorGuardado: string,
): { texto: string; tono: string } {
  if (estadoValor) {
    switch (estadoValor.tipo) {
      case "cargando":
        return { texto: "Cargando…", tono: "text-hint" };
      case "valor":
        return { texto: formatearSumaAsegurada(estadoValor.monto), tono: "text-slate" };
      case "no_disponible":
        return { texto: "No disponible", tono: "text-hint" };
      case "sin_vehiculo":
        break;
    }
  }
  const formateado = sumaReferencia(valorGuardado);
  return { texto: formateado, tono: formateado === "—" ? "text-hint" : "text-slate" };
}

export function EncabezadoVehiculo({ ramo }: { ramo?: string }) {
  return (
    <>
      <Encabezado titulo="Cargá el vehículo" />
      <div className="flex items-center gap-2">
        <span className="text-xs leading-4 text-hint">Ramo</span>
        {ramo && <StatusBadge estado="info">{ramo}</StatusBadge>}
      </div>
    </>
  );
}

export function valoresIniciales(decodificado: VehiculoDecodificado | null): ValoresFormularioVehiculo {
  return {
    version: null,
    textoBusqueda: decodificado ? `${decodificado.marca} ${decodificado.modelo}`.trim() : "",
    marca: decodificado?.marca ?? "",
    modelo: decodificado?.modelo ?? "",
    anio: decodificado ? String(decodificado.anio) : "",
    codigoPostal: "",
    localidad: "",
    sumaAsegurada: "",
    uso: "particular",
    gnc: false,
    ceroKm: false,
  };
}

interface VistaProps {
  ramo?: string;
  patente: string;
  valores: ValoresFormularioVehiculo;
  errores: ErroresVehiculo;
  enviando: boolean;
  anioActual?: number;
  estadoValor?: EstadoValorReferencia;
  catalogo?: CatalogoVehiculos;
  onCambiar: <K extends keyof ValoresFormularioVehiculo>(campo: K, valor: ValoresFormularioVehiculo[K]) => void;
  onElegirVersion: (version: VersionVehiculo) => void;
  onCambiarVehiculo: () => void;
  onCalcular: (e: FormEvent) => void;
  onEditarPatente: () => void;
  onVolver: () => void;
}

export function VistaFormularioVehiculo({
  ramo,
  patente,
  valores,
  errores,
  enviando,
  anioActual,
  estadoValor,
  catalogo,
  onCambiar,
  onElegirVersion,
  onCambiarVehiculo,
  onCalcular,
  onEditarPatente,
  onVolver,
}: VistaProps) {
  const suma = vistaSumaReferencia(estadoValor, valores.sumaAsegurada);
  const campo = (
    name: "anio" | "codigoPostal" | "localidad",
    label: string,
    placeholder: string,
    extra: { inputMode?: "numeric"; maxLength?: number } = {},
  ) => (
    <div className="min-w-0 flex-1">
      <TextField
        name={name}
        label={label}
        placeholder={placeholder}
        autoComplete="off"
        value={valores[name]}
        error={errores[name]}
        disabled={enviando}
        onChange={(e) => onCambiar(name, e.target.value)}
        {...extra}
      />
    </div>
  );

  return (
    <form noValidate onSubmit={onCalcular} className="flex w-full flex-col items-start gap-3 lg:max-w-[560px] lg:gap-4">
      <EncabezadoVehiculo ramo={ramo} />
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-medium text-title">Patente</span>
        <div className="flex items-center gap-3">
          <span className="text-sm text-title">{patente}</span>
          <button
            type="button"
            onClick={onEditarPatente}
            disabled={enviando}
            className="text-sm font-medium text-primary-deep underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:text-disabled-fg"
          >
            Cambiar patente
          </button>
        </div>
      </div>
      <div className="flex w-full items-start gap-3">
        {campo("anio", "Año", "4 números", { inputMode: "numeric" })}
        {campo("codigoPostal", "Código postal", "4 números", { inputMode: "numeric" })}
      </div>
      <BuscadorVehiculo
        anio={anioParaBuscador(valores.anio, anioActual)}
        texto={valores.textoBusqueda ?? ""}
        version={valores.version ?? null}
        error={errores.vehiculo}
        deshabilitado={enviando}
        catalogo={catalogo}
        onCambiarTexto={(texto) => onCambiar("textoBusqueda", texto)}
        onElegir={onElegirVersion}
        onCambiarVehiculo={onCambiarVehiculo}
      />
      <div className="flex w-full items-start gap-3">
        {campo("localidad", "Localidad", "Ej: Tandil", { maxLength: LOCALIDAD_MAXIMA })}
      </div>
      <div className="flex w-full items-start gap-3">
        <label className="flex w-full min-w-0 flex-1 flex-col gap-1.5">
          <span className="text-sm font-medium text-title">Uso</span>
          <select
            name="uso"
            value={valores.uso}
            disabled={enviando}
            onChange={(e) => onCambiar("uso", e.target.value as UsoVehiculo)}
            className={claseCampo(false, "w-full")}
          >
            {USOS.map((u) => (
              <option key={u} value={u}>
                {NOMBRE_USO[u]}
              </option>
            ))}
          </select>
        </label>
        <div className="flex w-full min-w-0 flex-1 flex-col gap-1.5">
          <span className="text-sm font-medium text-title">Suma asegurada (referencia)</span>
          <div className={`flex h-10 w-full items-center rounded-md border border-field bg-disabled px-3 text-sm ${suma.tono}`}>
            {suma.texto}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-4">
        <Interruptor name="gnc" label="GNC" checked={valores.gnc} disabled={enviando} onChange={(e) => onCambiar("gnc", e.target.checked)} />
        <Interruptor name="ceroKm" label="0 km" checked={valores.ceroKm} disabled={enviando} onChange={(e) => onCambiar("ceroKm", e.target.checked)} />
      </div>
      <div className="flex w-full flex-col gap-2 lg:flex-row">
        <BrandButton type="submit" className={BOTON} disabled={enviando}>
          Calcular cotización
        </BrandButton>
        <BrandButton variant="secondary" className={BOTON} onClick={onVolver}>
          Volver
        </BrandButton>
      </div>
    </form>
  );
}

interface FormularioProps {
  ramo?: string;
  patente: string;
  valores: ValoresFormularioVehiculo;
  estadoValor?: EstadoValorReferencia;
  catalogo?: CatalogoVehiculos;
  onCambiarValor: VistaProps["onCambiar"];
  onElegirVersion: (version: VersionVehiculo) => void;
  onCambiarVehiculo: () => void;
  onEditarPatente: () => void;
  onVolver: () => void;
  anioActual?: number;
}

export function FormularioVehiculo({
  ramo,
  patente,
  valores,
  estadoValor,
  catalogo,
  onCambiarValor,
  onElegirVersion,
  onCambiarVehiculo,
  onEditarPatente,
  onVolver,
  anioActual,
}: FormularioProps) {
  const { enviar } = useCotizacion();
  const router = useRouter();
  const [errores, setErrores] = useState<ErroresVehiculo>({});
  const [enviando, setEnviando] = useState(false);
  const yaEnviado = useRef(false);

  function calcular(e: FormEvent) {
    e.preventDefault();
    if (yaEnviado.current) return;
    const resultado = resolverFormularioVehiculo(patente, valores, anioActual ?? new Date().getFullYear());
    if (resultado.tipo === "invalido") {
      setErrores(resultado.errores);
      return;
    }
    yaEnviado.current = true;
    setErrores({});
    setEnviando(true);
    enviar({ tipo: "cargarVehiculo", vehiculo: resultado.vehiculo });
    router.push("/cotizar/resultado");
  }

  return (
    <VistaFormularioVehiculo
      ramo={ramo}
      patente={patente}
      valores={valores}
      errores={errores}
      enviando={enviando}
      anioActual={anioActual}
      estadoValor={estadoValor}
      catalogo={catalogo}
      onCambiar={onCambiarValor}
      onElegirVersion={onElegirVersion}
      onCambiarVehiculo={onCambiarVehiculo}
      onCalcular={calcular}
      onEditarPatente={onEditarPatente}
      onVolver={onVolver}
    />
  );
}
