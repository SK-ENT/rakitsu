# Cloud Run release preparation

From the recipe directory, verify the curated source and stage only the
recipes tested on the exact public release.

```sh
python3 verify.py
stage_parent=$(mktemp -d)
python3 cloud/stage.py "$stage_parent/build"
docker build -t rakitsu-recipes:alpha1 "$stage_parent/build"
```

The staged context contains the catalog, its stories and reports, and
the matching ZIPs. The server code and install metadata sit outside the
static root.

## Private staging

1. Use a dedicated Google Cloud project and choose a region, Artifact
   Registry repository, and Firestore location. Configure separate service
   accounts for aggregate writes and dashboard reads.
2. Enable Firestore TTL on the `expireAt` field in the configured
   collection. Both services use the same project and collection.
3. Configure a service-scoped Cloud Logging exclusion for Cloud Run
   request logs before accepting visitors. Review any other logging sinks
   or load balancers that receive traffic to these services.
4. Push a Linux amd64 image to Artifact Registry and use the immutable
   image digest. Deploy both Cloud Run services with authentication required.

```sh
gcloud builds submit "$stage_parent/build" --project PROJECT --tag IMAGE_TAG
gcloud run deploy rakitsu-recipes-public --project PROJECT --region REGION \
  --image IMAGE_DIGEST --no-allow-unauthenticated --service-account WRITER_EMAIL \
  --set-env-vars RECIPES_MODE=public,GOOGLE_CLOUD_PROJECT=PROJECT
gcloud run deploy rakitsu-recipes-dashboard --project PROJECT --region REGION \
  --image IMAGE_DIGEST --no-allow-unauthenticated --iap --service-account READER_EMAIL \
  --set-env-vars RECIPES_MODE=dashboard,GOOGLE_CLOUD_PROJECT=PROJECT
```

Grant IAP access on the dashboard only to the owner account. Follow the
[IAP setup guide](https://docs.cloud.google.com/run/docs/securing/identity-aware-proxy-cloud-run)
to grant the IAP service agent Cloud Run Invoker and configure OAuth
when required. The dashboard relies on Cloud Run and IAP for authorization.
Set the dashboard's optional `RECIPES_METRICS_URL` environment variable to the
HTTPS metrics page for the catalog service.
Cloud Run request log exclusions are documented under
[Cloud Run logging](https://docs.cloud.google.com/run/docs/logging#control_request_log_resource_usage_services_only).

Verify in staging that the catalog serves every expected asset and ZIP,
that a valid event increments its Firestore counter, that the catalog
returns 404 for `/analytics`, and that unauthenticated and unauthorized
accounts cannot reach the dashboard. Verify the authorized owner can
open the dashboard, see the counter, and that request logs are excluded.
Enable anonymous access to the catalog only as a separate release action
after these checks.

## Data collected

The client sends the recipe ID and event type. Firestore stores totals by
UTC date, recipe, and event, plus the TTL timestamp. Search remains local.
The catalog sends no visitor identifiers, cookies, or search text to its
analytics endpoint, and the server suppresses request access logs.
