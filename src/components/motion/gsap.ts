// Única puerta de entrada a GSAP: registra ScrollTrigger una vez para todo el proyecto.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };
