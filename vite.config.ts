import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';
import { resolve } from 'path';

export default defineConfig({
    plugins: [
        dts({
            include: [resolve(__dirname, 'src')],
            exclude: [resolve(__dirname, 'src/tests')],
            outDir: resolve(__dirname, 'dist'),
            tsconfigPath: resolve(__dirname, 'tsconfig.json'),
            pathsToAliases: false,
        }),
    ],

    build: {
        lib: {
            entry: resolve(__dirname, 'src/index.ts'),
            name: 'ReactSheetMapper',
            fileName: 'react-sheet-mapper',
            formats: ['es', 'cjs'],
            cssFileName: 'style',
        },
        rollupOptions: {
            external: ['react', 'react-dom', 'react/jsx-runtime', 'xlsx'],
            output: {
                globals: { react: 'React', 'react-dom': 'ReactDOM', xlsx: 'XLSX' },
            },
        },
        outDir: resolve(__dirname, 'dist'),
        emptyOutDir: true,
    },
});
