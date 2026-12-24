import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // `next dev` escribe en la terminal los argumentos de cada Server Action, y ahí viaja el DNI del conductor (ERP-342, CA-7).
  logging: { serverFunctions: false },
}

export default nextConfig
