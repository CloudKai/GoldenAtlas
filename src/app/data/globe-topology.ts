/// <reference types="vite/client" />
import type { Topology, GeometryCollection } from "topojson-specification";
import raw from "./globe-topology.topojson?raw";

export const topology: Topology<{ countries: GeometryCollection }> = JSON.parse(raw);
