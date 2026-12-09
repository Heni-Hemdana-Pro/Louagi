FROM php:8.2-apache

# Installer la librairie client PostgreSQL (libpq), ca-certificates et l'extension pdo_pgsql pour Neon
RUN apt-get update && apt-get install -y --no-install-recommends libpq-dev ca-certificates \
    && docker-php-ext-install pdo_pgsql \
    && rm -rf /var/lib/apt/lists/*

# Copier le projet dans le répertoire Apache
COPY . /var/www/html/

# Autoriser Apache à écrire le cache dans /var/www/html/php (ex: cache_municipalites.json)
RUN chown -R www-data:www-data /var/www/html/php

# Écouter sur le port fourni par Render ($PORT) ou 80 par défaut
EXPOSE 80
CMD ["sh", "-c", "sed -i \"s/Listen 80/Listen ${PORT:-80}/g\" /etc/apache2/ports.conf && sed -i \"s/:80/:${PORT:-80}/g\" /etc/apache2/sites-available/000-default.conf && apache2-foreground"]
