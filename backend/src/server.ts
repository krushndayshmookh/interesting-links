import cookieParser from 'cookie-parser';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import morgan from 'morgan';
import path from 'path';

dotenv.config();

const PORT = Number(process.env.PORT ?? 4000);
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN ?? 'http://localhost:9000';
const FRONTEND_DIR =
	process.env.FRONTEND_DIR ?? path.join(__dirname, '../../frontend/dist/spa');

const defaultTopics = [
	{ id: 'frontend', name: 'Frontend' },
	{ id: 'backend', name: 'Backend' },
	{ id: 'devtools', name: 'Dev Tools' },
	{ id: 'learning', name: 'Learning' },
	{ id: 'other', name: 'Other' },
];

export function createServer() {
	const app = express();

	app.use(
		cors({
			origin: FRONTEND_ORIGIN,
			credentials: true,
		})
	);
	app.use(express.json());
	app.use(cookieParser());
	app.use(morgan('dev'));

	app.get('/api/health', (_req, res) => {
		res.json({ status: 'ok' });
	});

	app.get('/api/topics', (_req, res) => {
		res.json({ topics: defaultTopics });
	});

	app.get('/api/links', (_req, res) => {
		res.json({ links: [] });
	});

	app.post('/api/links', (_req, res) => {
		res.status(501).json({ error: 'Link creation not implemented yet' });
	});

	app.get('/api/auth/github/login', (_req, res) => {
		res.status(501).json({ error: 'GitHub login not implemented yet' });
	});

	app.get('/api/auth/github/callback', (_req, res) => {
		res.status(501).json({ error: 'GitHub callback not implemented yet' });
	});

	app.post('/api/auth/logout', (_req, res) => {
		res.status(501).json({ error: 'Logout not implemented yet' });
	});

	// Serve prebuilt frontend SPA from Quasar output
	app.use(express.static(FRONTEND_DIR));
	app.get('*', (_req, res) => {
		res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
	});

	return app;
}

const app = createServer();

if (!process.env.VERCEL) {
	app.listen(PORT, () => {
		console.log(`Backend listening on http://localhost:${PORT}`);
	});
}

export default app;
