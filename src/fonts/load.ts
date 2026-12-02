// Apenas arquivos locais dos seis pacotes autorizados. Ausência é detectada por
// requireFont, que bloqueia canvas/exportação em vez de usar fallback silencioso.
import.meta.glob('/node_modules/@fontsource-variable/{inter,manrope,dm-sans,playfair-display,cormorant-garamond,lora}/{index,wght-italic}.css', { eager: true, exhaustive: true });
