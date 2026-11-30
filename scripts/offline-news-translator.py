"""Translate public queued text locally; no network calls or database credentials."""
import json
import os
import sys


def main():
    import ctranslate2
    from transformers import M2M100Tokenizer
    from langid.langid import LanguageIdentifier, model
    path = os.environ.get('CIO_TRANSLATION_MODEL_DIR', '.translation-model')
    tokenizer = M2M100Tokenizer.from_pretrained(path, local_files_only=True)
    translator = ctranslate2.Translator(path, compute_type='int8', intra_threads=4, inter_threads=1)
    identifier = LanguageIdentifier.from_modelstring(model, norm_probs=True)
    print(json.dumps({'ready': True}), flush=True)
    for line in sys.stdin:
        batch = json.loads(line)
        completed = []
        tasks = []
        source_batch = []
        for row in batch:
            hint = row.get('original_language')
            if hint not in tokenizer.lang_code_to_id:
                hint = None
            detected, confidence = identifier.classify(row['headline'] + ' ' + row['summary'])
            language = hint or detected
            if language not in tokenizer.lang_code_to_id or (not hint and confidence < 0.90):
                continue
            if language == 'en':
                completed.append(dict(id=row['id'], language='en', headline=row['headline'], summary=row['summary']))
                continue
            tokenizer.src_lang = language
            texts = [row['headline']] + ([row['summary']] if row['summary'] else [])
            sources = [tokenizer.convert_ids_to_tokens(tokenizer.encode(text)) for text in texts]
            if any(len(source) > 1000 for source in sources):
                continue  # Never silently truncate news evidence.
            tasks.append((row, language, len(source_batch), len(sources)))
            source_batch.extend(sources)
        if source_batch:
            translated = translator.translate_batch(source_batch, target_prefix=[[tokenizer.lang_code_to_token['en']]] * len(source_batch), beam_size=3, max_decoding_length=512, max_batch_size=16)
            for row, language, start, count in tasks:
                output = [tokenizer.decode(tokenizer.convert_tokens_to_ids(result.hypotheses[0][1:]), skip_special_tokens=True) for result in translated[start:start + count]]
                completed.append(dict(id=row['id'], language=language, headline=output[0], summary=output[1] if len(output) > 1 else ''))
        print(json.dumps({'items': completed}), flush=True)


if __name__ == '__main__':
    main()
