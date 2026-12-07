.PHONY: install build test coverage lint format deploy demo demo-down

install:
	npm ci

build:
	npm run build

test:
	npm test

coverage:
	npm run test:coverage

lint:
	npm run format:check
	npm run lint

deploy:
	npm run deploy:testnet

demo:
	docker compose up --build --detach
	@attempt=0; until curl --fail --silent http://localhost:3000/ready >/dev/null; do \
		attempt=$$((attempt + 1)); \
		if [ $$attempt -ge 30 ]; then echo "API did not become ready; inspect docker compose logs." >&2; exit 1; fi; \
		sleep 2; \
	done
	docker compose exec -T -e DEMO_DATA_ENABLED=true api node scripts/seed-demo.js
	docker compose exec -T api node scripts/smoke-test.js

demo-down:
	docker compose down
