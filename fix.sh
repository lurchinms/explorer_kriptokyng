cd /home/pool/explorer_kriptokyng/web
npm run build
sudo systemctl restart explorer-frontend
sudo systemctl status explorer-frontend --no-pager
