# Mozilla Add-ons – Reproducible Firefox Build

## Build environment

Tested environment:

- OS: Windows 11
    
- Node.js: 26.12.1
    
- pnpm: 12.30.1
    

## Install prerequisites

Install Node.js 26.12.1:  
[https://nodejs.org/](https://nodejs.org/)

Install pnpm:

```
npm install --global pnpm@12.30.1
```

Verify versions:

```
node --version
pnpm --version
```

## Build instructions

Run these commands from the project root:

```
pnpm install --frozen-lockfile
pnpm build:firefox
```

The Firefox extension files are generated in:

```
build-firefox/
```

To create the distributable Firefox archive:

```
pnpm package:firefox
```

The resulting package is placed in:

```
dist/
```

## Build verification

The following checks were successfully performed:

```
pnpm install --frozen-lockfile
pnpm build:firefox
pnpm lint:tsc
```

## Dependencies

All dependencies and their versions are declared in package.json and pnpm-lock.yaml.

Dependencies are installed using the official pnpm package manager.

## Source code

This archive contains the original, human-readable project source code, including the TypeScript files and build scripts.

The build process uses tsx and esbuild to generate the Firefox extension.

Original project:  
[https://github.com/jmerle/competitive-companion](https://github.com/jmerle/competitive-companion)

Extended version:  
[https://github.com/Pelmeni6/competitive-companion-electicode-](https://github.com/Pelmeni6/competitive-companion-electicode-)