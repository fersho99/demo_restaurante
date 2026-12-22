import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { base, encuadre, type Parada } from "./encuadre";

/** La cámara recorre la foto al bajar. Devuelve la función que deshace todo. */
export function iniciarRecorrido(seccion: HTMLElement, paradas: Parada[], proporcion: number) {
  gsap.registerPlugin(ScrollTrigger);
  const cuadro = seccion.querySelector<HTMLElement>("[data-cuadro]")!;
  const foto = seccion.querySelector<HTMLElement>("[data-foto]")!;
  const q = gsap.utils.selector(seccion);
  const pantalla = () => ({ ancho: cuadro.clientWidth, alto: cuadro.clientHeight });
  const medir = () => {
    const b = base(pantalla(), proporcion);
    Object.assign(foto.style, { width: `${b.ancho}px`, height: `${b.alto}px` });
  };

  const contexto = gsap.context(() => {
    medir();
    foto.dataset.activa = "";
    ScrollTrigger.addEventListener("refreshInit", medir);
    gsap.set(foto, encuadre(pantalla(), proporcion));

    const t = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: { trigger: seccion, start: "top top", end: "bottom bottom", scrub: 0.35, invalidateOnRefresh: true },
    });
    t.to(q("[data-portada]"), { autoAlpha: 0, y: -60, duration: 0.35, ease: "power1.in" }, 0.05).to(q("[data-sombra=inicio]"), { opacity: 0, duration: 0.5 }, 0.1);
    paradas.forEach((parada, i) => {
      const a = 0.1 + i * 1.5;
      const sombra = q(`[data-sombra=${parada.lado}]`);
      const plato = q(`[data-plato="${i}"]`);
      const meta = () => encuadre(pantalla(), proporcion, parada);
      t.to(foto, { x: () => meta().x, y: () => meta().y, scale: () => meta().scale, duration: 1, ease: "power2.inOut" }, a)
        .to(sombra, { opacity: 1, duration: 0.4 }, a + 0.55)
        .fromTo(plato, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, a + 0.75);
      if (i < paradas.length - 1) t.to(plato, { autoAlpha: 0, duration: 0.2 }, a + 1.5).to(sombra, { opacity: 0, duration: 0.4 }, a + 1.5);
    });
    t.to({}, { duration: 0.35 });
  }, seccion);

  return () => {
    ScrollTrigger.removeEventListener("refreshInit", medir);
    contexto.revert();
    delete foto.dataset.activa;
    foto.removeAttribute("style");
  };
}
