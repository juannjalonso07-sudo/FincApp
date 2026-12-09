-- =====================================================================================
-- El Encargado puede completar los datos de cada cuadro (pedido de Juan, 9/12/2026)
-- -------------------------------------------------------------------------------------
-- `cuadro` es owner_only: el Encargado no crea ni borra cuadros y, al editar, sync_push solo
-- le acepta los campos de `manager_fields` (cualquier otro se rechaza como `role_forbidden`).
-- Hasta ahora eran estado, variedad y nota. Se suman los datos de "Cómo está plantado":
--   cond  sistema de conducción      pie   portainjerto        viv  vivero
--   dh    distancia entre hileras    dp    entre plantas       dens plantas por hectárea
--   hil   cantidad de hileras        tplan tipo de plantación
-- Siguen siendo solo del Dueño: el cultivo (esp), el año de plantación (anio), la superficie (ha),
-- el nombre (nom), la finca, el lugar y el dibujo en el plano (i, j, w, h, forma, tipo), además de crear y borrar.
-- No cambia funciones, policies ni permisos; no toca registros. Volver a correrla no cambia nada.
-- =====================================================================================
update public.entity_types
   set manager_fields = array['estado', 'var', 'nota', 'cond', 'pie', 'viv', 'dh', 'dp', 'dens', 'hil', 'tplan']
 where name = 'cuadro';
