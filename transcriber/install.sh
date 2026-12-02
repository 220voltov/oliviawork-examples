#!/bin/sh
cd "$(dirname "$0")" || exit 1
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
echo "Дальше: .venv/bin/python app.py запись.mp3"
echo "Первый запуск скачает модель, около 1,6 ГБ. Windows этой сборкой не проверялась."
