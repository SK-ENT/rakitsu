FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY requirements.txt /app/
RUN pip install --no-cache-dir -r requirements.txt
COPY serve.py /app/
COPY site /app/site
USER 65532:65532
CMD ["sh", "-c", "exec python3 serve.py --directory /app/site --port ${PORT:-8080} --host 0.0.0.0 --mode ${RECIPES_MODE:-public}"]
