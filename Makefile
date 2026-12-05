.PHONY: install build test coverage lint format deploy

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
