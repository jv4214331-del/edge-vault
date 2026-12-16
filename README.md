# Edge Vault · Node.js + SQLite

Un dispositivo que reenvía un lote después de una desconexión no debería duplicar su historial. Esta CLI mantiene una estación por base de datos, con el segundo UTC como clave. Un duplicado idéntico se omite; una lectura distinta en el mismo segundo cancela **todo** el lote. No sobrescribe datos previos.

Desde esta carpeta con Node.js 24:

```sh
node vault.mjs import station.db ./sample.json
node vault.mjs export station.db 1797440400
node --test test.mjs
```

El segundo argumento de exportación es un cursor opcional e inclusivo. La salida se ordena por tiempo. El lote se lee completo en memoria. Solo se conservan los cuatro campos del [formato común](#datos). No incluye sincronización remota ni cifrado.
## Datos

[sample.json](sample.json) contiene datos **simulados**, no mediciones de Hidroponia Pro. Una estación por archivo, cada cinco minutos. Cada objeto incluye:

- time: segundos Unix UTC enteros no negativos, sin repetir y en orden para el análisis.
- ph: número entre 0 y 14.
- ec: conductividad en mS/cm, no negativa.
- temp: temperatura del agua en °C.

Los umbrales son ilustrativos: no son instrucciones para controlar equipos ni diagnosticar cultivos.


## Licencia

[MIT](LICENSE)

## Exportar un intervalo

`node vault.mjs export station.db 1797436800 1797440400 > tramo.json`

Ambos extremos se incluyen y se expresan en segundos Unix UTC. Omite el segundo para obtener todo desde el primero. La validación está en `samples.mjs`; las transacciones y consultas quedan en `vault.mjs`. Un registro inválido cancela el lote completo e indica su índice desde cero.
