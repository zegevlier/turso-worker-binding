import { createTursoBinding } from "../../dist/index";

export default {
	async fetch(request, env, ctx): Promise<Response> {
		let url = new URL(request.url);
		if (url.pathname !== "/") {
			return new Response("Not Found", { status: 404 });
		}

		// Try uncommenting this to use the normal D1 binding instead of the Turso one.
		env.D1 = createTursoBinding({
			url: env.TURSO_DATABASE_URL,
			authToken: env.TURSO_DATABASE_AUTH_TOKEN,
		});

		env.D1.exec("CREATE TABLE IF NOT EXISTS visits (count INTEGER);");
		const selectResult = await env.D1.prepare("SELECT count FROM visits").first<number>("count");
		let count = selectResult ?? 0;
		count++;

		if (selectResult === null) {
			await env.D1.prepare("INSERT INTO visits (count) VALUES (?)").bind(count).run();
		} else {
			await env.D1.prepare("UPDATE visits SET count = ?").bind(count).run();
		}

		return new Response(`This page has been visited ${count} times.`);
	},
} satisfies ExportedHandler<Env>;
