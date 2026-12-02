Olivia Transcriber

Архив не содержит веса модели. При первом запуске faster-whisper скачивает large-v3-turbo из репозитория mobiuslabsgmbh/faster-whisper-large-v3-turbo. Размер весов около 1,6 ГБ. Лицензия модели и движка — MIT. После загрузки распознавание работает без интернета, если каталог модели сохранён.

Проверенная система: Linux, Python 3.12, процессор без видеокарты. Windows 10 и 11 на стенде не запускались, поэтому сборка для Windows не заявляется. Для видео нужен ffmpeg. Несколько файлов обрабатываются по очереди. Результат каждого файла — result.txt, result.srt, result.vtt и result.json рядом с ним. Запись остаётся на этом компьютере.

Установка: python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
Запуск: .venv/bin/python app.py запись.mp3 запись2.wav
Проверка без скачивания модели: .venv/bin/python app.py --check
Уже скачанная модель: .venv/bin/python app.py запись.mp3 --model-dir каталог_модели
