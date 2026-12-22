-- Enlace a la página de la estación en la web nueva de Meteoclimatic (alba.meteoclimatic.com, desde el 22-12-2026).
-- El código antiguo (ESARA44…) se mantiene: sirve para no repetir la estación en la lista de Meteoclimatic de la zona.
ALTER TABLE estaciones ADD COLUMN meteoclimatic_web TEXT;
UPDATE estaciones SET meteoclimatic_web = 'https://alba.meteoclimatic.com/es/station/TE503/villastar' WHERE slug = 'villastar';
