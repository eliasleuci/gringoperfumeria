# Fotos de los perfumes

Cada foto se transforma en un frasco 3D que gira. Cuanto mejor la foto, mejor el 3D.

## Cómo tiene que ser la foto

- **De frente y derecha.** La cámara a la altura del frasco, sin inclinarla para arriba ni para abajo.
- **El frasco entero**, con la tapa, sin cortes y sin otros objetos (ni caja ni muestras).
- **Fondo liso.** Lo ideal es un **PNG sin fondo**. Si es JPG, que el fondo sea blanco o gris parejo, sin texturas. El sistema lo quita solo.
- **Sin reflejo del frasco en la mesa.** Una sombra suave no es problema.
- **Mínimo 1000 px de alto.** Más de 2000 px no suma; se achica igual.
- **Foto de atrás** (opcional): mismo encuadre, con el frasco girado 180°.

## Nombres de archivo

Usá el `id` del catálogo:

```
fotos/lattafa-khamrah.png         ← frente
fotos/lattafa-khamrah-atras.png   ← atrás (opcional)
```

Después cargá la ruta en `js/catalogo.js` (campo `foto` y, si hay, `fotoAtras`).

## Forma del frasco

El volumen 3D se arma con la silueta de la foto. Hay que indicar cómo es de costado:

| forma        | cuándo usarla                                     |
|--------------|---------------------------------------------------|
| `'cuadrado'` | frascos rectangulares o facetados (por defecto)   |
| `'redondo'`  | frascos redondos, esféricos o cilíndricos         |
| `'plano'`    | frascos tipo petaca, finitos de costado           |

Con `profundidad` (de 0.2 a 1) se ajusta qué tan grueso se ve, por ejemplo `profundidad:0.5`.

## Quitar el fondo antes de subir (recomendado)

Si el fondo no es parejo, conviene sacarlo antes:

- **Web:** remove.bg o Canva ("Quitar fondo"). Exportá en PNG.
- **Por lote, en la compu (Python):** la herramienta `rembg` procesa una carpeta entera:
  ```bash
  pip install "rembg[cpu,cli]"
  rembg p fotos-originales fotos
  ```
