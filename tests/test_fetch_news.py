import importlib.util
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch


MODULE_PATH = Path(__file__).parents[1] / "scripts" / "fetch_news.py"
SPEC = importlib.util.spec_from_file_location("fetch_news", MODULE_PATH)
fetch_news = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(fetch_news)


class FetchNewsTests(unittest.TestCase):
    def test_canonical_url_removes_tracking_and_fragment(self):
        value = "https://Example.com/story/?utm_source=x&id=7#section"
        self.assertEqual(fetch_news.canonical_url(value), "https://example.com/story?id=7")

    def test_canonical_url_rejects_unsafe_schemes_and_credentials(self):
        self.assertEqual(fetch_news.canonical_url("javascript:alert(1)"), "")
        self.assertEqual(fetch_news.canonical_url("file:///etc/passwd"), "")
        self.assertEqual(fetch_news.canonical_url("https://user:pass@example.com/story"), "")

    def test_private_network_urls_are_blocked(self):
        self.assertFalse(fetch_news.is_public_http_url("http://127.0.0.1/admin"))
        self.assertFalse(fetch_news.is_public_http_url("http://169.254.169.254/latest/meta-data"))
        self.assertFalse(fetch_news.is_public_http_url("http://[::1]/"))

    def test_article_urls_must_stay_on_the_publishers_domains(self):
        self.assertTrue(fetch_news.is_allowed_publisher_url("https://www.aljazeera.com/news/story", "Al Jazeera"))
        self.assertTrue(fetch_news.is_allowed_publisher_url("https://www.bbc.co.uk/news/story", "BBC World"))
        self.assertTrue(fetch_news.is_allowed_publisher_url("https://feeds.bbci.co.uk/news/world/rss.xml", "BBC World"))
        self.assertFalse(fetch_news.is_allowed_publisher_url("https://bbci.co.uk.evil.example/news", "BBC World"))
        self.assertFalse(fetch_news.is_allowed_publisher_url("https://aljazeera.com.evil.example/story", "Al Jazeera"))
        self.assertFalse(fetch_news.is_allowed_publisher_url("https://example.com/redirect", "ANSA"))

    def test_stable_id_does_not_depend_on_position(self):
        entry = {"id": "https://example.com/story"}
        first = fetch_news.stable_id("Fonte", entry, entry["id"], "Titolo")
        second = fetch_news.stable_id("Fonte", entry, entry["id"], "Titolo cambiato")
        self.assertEqual(first, second)
        self.assertRegex(first, r"^[a-f0-9]{20}$")

    def test_promotional_content_is_rejected(self):
        self.assertTrue(fetch_news.is_low_value("Starter kit at lowest price", "Prime Day deal"))

    def test_language_detection(self):
        self.assertEqual(fetch_news.detect_language("Il governo approva la legge con il voto della Camera"), "it")
        self.assertEqual(fetch_news.detect_language("The government approves the law after a vote"), "en")
        self.assertEqual(fetch_news.detect_language("El gobierno aprueba la ley después del voto"), "es")
        self.assertEqual(fetch_news.article_language("L'impatto tra un bus e un camper", "ANSA"), "it")

    def test_weak_economy_word_does_not_move_general_news(self):
        entry = {"title": "Terremoto, riaperto il porto", "summary": "Danni per il commercio locale"}
        category, _score = fetch_news.classify_entry(entry, {"name": "ANSA", "cat": "politica-italiana"})
        self.assertEqual(category, "politica-italiana")

    def test_strong_ai_signal_moves_general_news(self):
        entry = {"title": "AI Act e tutela dei dati", "summary": "Il Garante interviene sull'intelligenza artificiale"}
        category, _score = fetch_news.classify_entry(entry, {"name": "ANSA", "cat": "politica-italiana"})
        self.assertEqual(category, "ai")

    def test_road_accident_metaphor_is_not_classified_as_conflict(self):
        entry = {
            "title": "Tragedia sulla Terni-Rieti, sei morti e 34 feriti in uno scontro",
            "summary": "L'impatto tra un bus e un camper. Presidente dell'Umbria: scenario di guerra",
        }
        category, _score = fetch_news.classify_entry(entry, {"name": "ANSA", "cat": "politica-italiana"})
        self.assertEqual(category, "politica-italiana")

    def test_wildfire_historical_comparison_is_not_classified_as_conflict(self):
        entry = {
            "title": "L'incendio che ha travolto una regione francese",
            "summary": "È il più esteso dalla seconda guerra mondiale e ha costretto migliaia di persone a evacuare",
        }
        category, _score = fetch_news.classify_entry(entry, {"name": "El Pais", "cat": "geopolitica"})
        self.assertEqual(category, "geopolitica")

    def test_historical_memorial_from_general_source_is_geopolitics(self):
        entry = {
            "title": "Uganda unveils statue of Israel PM's brother",
            "summary": "The soldier died during the historic Entebbe rescue mission",
        }
        category, _score = fetch_news.classify_entry(entry, {"name": "Al Jazeera", "cat": "conflitti"})
        self.assertEqual(category, "geopolitica")

    def test_military_coup_is_geopolitics_not_automatically_conflict(self):
        entry = {
            "title": "Myanmar releases images of Aung San Suu Kyi",
            "summary": "She was detained after the 2021 military coup",
        }
        category, _score = fetch_news.classify_entry(entry, {"name": "Al Jazeera", "cat": "conflitti"})
        self.assertEqual(category, "geopolitica")

    def test_real_attack_remains_in_conflicts_even_when_an_incident_is_mentioned(self):
        entry = {
            "title": "Attacco missilistico a Gaza",
            "summary": "L'incidente ha coinvolto civili durante un raid israeliano",
        }
        category, _score = fetch_news.classify_entry(entry, {"name": "ANSA", "cat": "politica-italiana"})
        self.assertEqual(category, "conflitti")

    def test_italian_legal_case_about_hamas_is_not_an_armed_conflict(self):
        entry = {"title": "Inneggiare a Hamas è reato? La Cassazione decide", "summary": "La sentenza del tribunale italiano riguarda il reato di apologia."}
        source = {"name": "ANSA", "cat": "politica-italiana"}
        category, score = fetch_news.classify_entry(entry, source)
        self.assertEqual(category, "politica-italiana")
        self.assertGreater(score, 0)
        self.assertNotIn("conflitti", fetch_news.classify_categories(entry, source, category))

    def test_international_economy_belongs_to_both_sections(self):
        entry = {"title": "Trump annuncia nuovi dazi sulla Cina", "summary": "Le tariffe colpiscono commercio e mercati internazionali."}
        source = {"name": "BBC World", "cat": "geopolitica"}
        category, _ = fetch_news.classify_entry(entry, source)
        self.assertEqual(set(fetch_news.classify_categories(entry, source, category)), {"economia-tech", "geopolitica"})

    def test_real_conflict_remains_in_conflicts(self):
        entry = {"title": "Italia, il governo condanna un attacco a Gaza", "summary": "Il ministro interviene dopo il raid."}
        source = {"name": "ANSA", "cat": "politica-italiana"}
        category, _ = fetch_news.classify_entry(entry, source)
        self.assertIn("conflitti", fetch_news.classify_categories(entry, source, category))

    def test_israeli_diplomacy_is_not_automatically_a_conflict(self):
        entry = {"title": "Il primo ambasciatore di Israele presenta le credenziali", "summary": "L'incontro diplomatico riguarda le relazioni tra i due governi."}
        source = {"name": "BBC World", "cat": "geopolitica"}
        category, _ = fetch_news.classify_entry(entry, source)
        self.assertNotIn("conflitti", fetch_news.classify_categories(entry, source, category))

    def test_similar_same_source_items_are_duplicates(self):
        existing = [{
            "title": "Il governo approva la nuova legge sul lavoro",
            "summary": "Il governo approva la nuova legge sul lavoro dopo il voto finale in parlamento",
            "source": "ANSA", "url": "https://example.com/a"
        }]
        candidate = {
            "title": "Nuova legge sul lavoro approvata dal governo",
            "summary": "Dopo il voto finale in parlamento il governo approva la nuova legge sul lavoro",
            "source": "ANSA", "url": "https://example.com/b"
        }
        self.assertTrue(fetch_news.is_duplicate(candidate, existing))

    def test_requested_publishers_are_configured_with_working_feed_urls(self):
        sources = {source["name"]: source["url"] for source in fetch_news.RSS_SOURCES}
        self.assertEqual(sources["Facta"], "https://www.facta.news/feed.xml")
        self.assertEqual(sources["Internazionale"], "https://www.internazionale.it/subscribe/opinioni/")
        self.assertEqual(sources["Limes"], "https://www.limesonline.com/rss/")
        self.assertEqual(sources["Pagella Politica"], "https://pagellapolitica.it/feed.xml")
        self.assertGreater(fetch_news.ANALYSIS_MAX_AGE_HOURS, fetch_news.MAX_AGE_HOURS)

    def test_complete_feed_summary_is_not_truncated(self):
        ending = "Dettaglio conclusivo indispensabile."
        summary = ("Contesto e conseguenze della notizia. " * 120) + ending
        body = fetch_news.build_body({"summary": summary})
        self.assertGreater(len(body), 3000)
        self.assertTrue(body.endswith(ending))

    def test_generic_labels_are_not_accepted_as_complete_excerpts(self):
        self.assertFalse(fetch_news.has_complete_excerpt(
            "Il riassunto geopolitico degli ultimi sette giorni.", "Limes"
        ))
        self.assertTrue(fetch_news.has_complete_excerpt(
            "La crisi modifica i rapporti regionali, coinvolge i governi europei e produce conseguenze economiche già misurabili.",
            "Limes",
        ))

    def test_preview_uses_article_when_feed_summary_is_too_short(self):
        summary = "Una descrizione troppo breve per essere utile."
        body = " ".join([
            "La decisione è stata annunciata dal governo dopo settimane di confronto.",
            "Il provvedimento coinvolge amministrazioni locali, imprese e cittadini.",
            "Entrerà in vigore a settembre e prevede una verifica dopo sei mesi.",
            "Le opposizioni chiedono chiarimenti sui costi e sui tempi di attuazione.",
            "Il ministero pubblicherà i dati completi nel prossimo rapporto.",
        ])
        preview = fetch_news.build_preview(summary, body)
        self.assertGreater(len(preview), len(summary))
        self.assertLessEqual(len(preview), fetch_news.PREVIEW_MAX_CHARS)
        self.assertIn("Entrerà in vigore", preview)

    def test_preview_truncates_at_sentence_boundary(self):
        text = ("Prima frase con informazioni verificabili. " * 20) + "Dettaglio finale."
        preview = fetch_news.truncate_at_sentence(text, 300)
        self.assertLessEqual(len(preview), 300)
        self.assertTrue(preview.endswith("."))

    def test_sentence_boundary_never_exceeds_limit(self):
        text = ("Parola " * 77) + "fine. Testo successivo."
        self.assertLessEqual(len(fetch_news.truncate_at_sentence(text, 560)), 560)

    def test_editorial_footer_is_removed_from_article_text(self):
        text = "Primo paragrafo con i fatti.\nRiproduzione riservata © Copyright ANSA"
        self.assertEqual(fetch_news.clean_article_text(text), "Primo paragrafo con i fatti.")

    def test_extraction_labels_and_repeated_title_are_removed(self):
        title = "Titolo della notizia"
        text = "\n".join([
            title, "NewsFeed", title, "3' di lettura", "I punti chiave",
            "Primo paragrafo con informazioni utili.",
        ])
        self.assertEqual(
            fetch_news.clean_article_text(text, title),
            "Primo paragrafo con informazioni utili.",
        )

    def test_stray_mojibake_marker_is_removed(self):
        self.assertEqual(
            fetch_news.clean_html('Address "âincreased speculation" today.'),
            'Address "increased speculation" today.',
        )

    def test_media_credits_are_removed_when_media_is_not_republished(self):
        text = (
            "Primo paragrafo con i fatti.\n"
            "Immagine in anteprima: Frame video TG2000 via YouTube\n"
            "Secondo paragrafo con il contesto. (Source: Bloomberg)"
        )
        self.assertEqual(
            fetch_news.clean_article_text(text),
            "Primo paragrafo con i fatti.\n\nSecondo paragrafo con il contesto.",
        )

    def test_mentions_of_photos_and_videos_remain_part_of_the_news(self):
        text = "Le fotografie diffuse dal governo mostrano la leader durante l'incontro."
        self.assertEqual(fetch_news.clean_article_text(text), text)

    def test_server_news_payload_is_strict_json(self):
        item = {
            "id": "a" * 20, "title": "Titolo", "summary": "Sintesi", "preview": "Anteprima",
            "body": "Corpo", "content_status": "full", "source": "Fonte",
            "url": "https://example.com/story", "pub_ts": 1, "published_at": None,
            "language": "it", "score": 1,
        }
        payload = fetch_news.generate_news_json({"politica-italiana": [item]}, 123, {"total_articles": 1})
        parsed = json.loads(payload)
        self.assertEqual(parsed["timestamp"], 123)
        self.assertEqual(parsed["articles"][0]["cat"], "politica-italiana")
        self.assertEqual(parsed["articles"][0]["categories"], ["politica-italiana"])
        self.assertIn("body_hash", parsed["articles"][0])
        self.assertIn("reading_time", parsed["articles"][0])
        self.assertIn("is_analysis", parsed["articles"][0])
        self.assertEqual(parsed["articles"][0]["related_sources"], [])
        self.assertIn("body", parsed["articles"][0])
        item['categories'] = ['politica-italiana', 'geopolitica']
        parsed = json.loads(fetch_news.generate_news_json({'politica-italiana': [item]}, 123, {}))
        self.assertEqual(len(parsed['articles']), 1)
        self.assertEqual(parsed['articles'][0]['categories'], item['categories'])
        js = fetch_news.generate_news_js({'politica-italiana': [dict(item, time='ora')]}, 123, {})
        self.assertIn('categories: ["politica-italiana", "geopolitica"]', js)
        self.assertIn('preview: "Anteprima"', js)
        self.assertIn('body_hash:', js)
        self.assertIn('reading_time:', js)
        self.assertIn('is_analysis:', js)
        self.assertIn('related_sources:', js)
        self.assertNotIn('body:', js)

    def test_reading_time_body_hash_and_analysis_helpers(self):
        self.assertEqual(fetch_news.compute_reading_time("parola " * 50), 1)
        self.assertEqual(fetch_news.compute_reading_time("parola " * 1100), 5)
        first = fetch_news.compute_body_hash("Titolo", "Corpo articolo")
        second = fetch_news.compute_body_hash("Titolo", "Corpo articolo")
        self.assertRegex(first, r"^[a-f0-9]{8}$")
        self.assertEqual(first, second)
        self.assertNotEqual(first, fetch_news.compute_body_hash("Titolo", "Altro corpo"))
        self.assertTrue(fetch_news.is_analysis_article({"source": "Limes", "reading_time": 2}))
        self.assertTrue(fetch_news.is_analysis_article({"source": "ANSA", "reading_time": 5}))
        self.assertFalse(fetch_news.is_analysis_article({"source": "ANSA", "reading_time": 3}))

    def test_attach_related_source_validates_cross_source_domains_and_limits_to_three(self):
        existing = {"source": "ANSA", "url": "https://www.ansa.it/notizia", "title": "Notizia principale"}
        self.assertFalse(fetch_news.attach_related_source(existing, {
            "source": "ANSA", "url": "https://www.ansa.it/altra", "title": "Stessa fonte"
        }))
        self.assertFalse(fetch_news.attach_related_source(existing, {
            "source": "BBC World", "url": "http://www.bbc.co.uk/news/story", "title": "Solo HTTP"
        }))
        self.assertFalse(fetch_news.attach_related_source(existing, {
            "source": "BBC World", "url": "https://evil.example/news/story", "title": "Dominio non consentito"
        }))
        candidates = [
            ("AGI", "https://www.agi.it/story"),
            ("BBC World", "https://www.bbc.co.uk/news/story"),
            ("The Guardian", "https://www.theguardian.com/world/story"),
            ("Deutsche Welle", "https://www.dw.com/en/story"),
        ]
        for idx, (src, url) in enumerate(candidates):
            added = fetch_news.attach_related_source(existing, {"source": src, "url": url, "title": f"Titolo {idx}"})
            self.assertEqual(added, idx < 3)
        self.assertEqual(len(existing["related_sources"]), 3)
        self.assertEqual([r["source"] for r in existing["related_sources"]], ["AGI", "BBC World", "The Guardian"])

    def test_should_skip_write_respects_signature_age_and_failed_sources(self):
        item = {
            "id": "a" * 20, "title": "Titolo", "summary": "Sintesi", "preview": "Anteprima",
            "body": "Corpo testo", "content_status": "full", "source": "ANSA",
            "url": "https://www.ansa.it/notizia", "pub_ts": 1000, "published_at": None,
            "language": "it", "score": 1, "body_hash": fetch_news.compute_body_hash("Titolo", "Corpo testo"),
            "reading_time": 1, "is_analysis": False, "related_sources": [],
        }
        buckets = {"politica-italiana": [item]}
        meta = {"failed_sources": []}
        with tempfile.TemporaryDirectory() as tmpdir:
            json_path = Path(tmpdir) / "news.json"
            self.assertFalse(fetch_news.should_skip_write(json_path, buckets, meta, 2000))
            json_path.write_text(fetch_news.generate_news_json(buckets, 1000, meta), encoding="utf-8")
            self.assertTrue(fetch_news.should_skip_write(json_path, buckets, meta, 1000 + 60 * 60))
            self.assertFalse(fetch_news.should_skip_write(json_path, buckets, meta, 1000 + 75 * 60))
            self.assertFalse(fetch_news.should_skip_write(json_path, buckets, {"failed_sources": ["Limes"]}, 2000))
            changed = dict(item, body="Corpo aggiornato", body_hash=fetch_news.compute_body_hash("Titolo", "Corpo aggiornato"))
            self.assertFalse(fetch_news.should_skip_write(json_path, {"politica-italiana": [changed]}, meta, 2000))

    def test_fetch_all_parallel_preserves_order_and_attaches_related_sources(self):
        sources = [
            {"name": "ANSA", "url": "https://www.ansa.it/feed.xml", "cat": "politica-italiana"},
            {"name": "AGI", "url": "https://www.agi.it/feed.xml", "cat": "politica-italiana"},
            {"name": "Limes", "url": "https://www.limesonline.com/rss/", "cat": "geopolitica"},
        ]
        long_summary = "Il governo e il parlamento approvano la riforma economica con misure su lavoro e bilancio pubblico. " * 4
        feeds = {
            "https://www.ansa.it/feed.xml": [
                {"title": "Riforma lavoro approvata in parlamento", "summary": long_summary, "link": "https://www.ansa.it/riforma"}
            ],
            "https://www.agi.it/feed.xml": [
                {"title": "Riforma lavoro approvata in parlamento", "summary": long_summary, "link": "https://www.agi.it/riforma"}
            ],
        }

        def fake_fetch_doc(url, _source_name, require_html=False):
            return SimpleNamespace(content=url.encode("utf-8")) if url in feeds else None

        def fake_parse(content):
            return SimpleNamespace(entries=feeds[content.decode("utf-8")])

        with patch.object(fetch_news, "RSS_SOURCES", sources), \
             patch.object(fetch_news, "MIN_TOTAL_ARTICLES", 1), \
             patch.object(fetch_news, "fetch_public_document", side_effect=fake_fetch_doc), \
             patch.object(fetch_news.feedparser, "parse", side_effect=fake_parse), \
             patch.object(fetch_news, "fetch_public_article", return_value=None):
            result, meta = fetch_news.fetch_all()

        self.assertEqual(meta["successful_sources"], 2)
        self.assertEqual(meta["failed_sources"], ["Limes"])
        items = result["politica-italiana"]
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["source"], "ANSA")
        self.assertEqual(len(items[0]["related_sources"]), 1)
        self.assertEqual(items[0]["related_sources"][0]["source"], "AGI")
        self.assertRegex(items[0]["body_hash"], r"^[a-f0-9]{8}$")
        self.assertGreaterEqual(items[0]["reading_time"], 1)
        self.assertFalse(items[0]["is_analysis"])


if __name__ == "__main__":
    unittest.main()
