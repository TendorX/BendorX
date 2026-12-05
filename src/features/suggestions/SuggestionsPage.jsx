import { Lightbulb, LoaderCircle, Send } from 'lucide-react';
import { TelegramGate } from '../../components/common/AppOverlays.jsx';

export default function SuggestionsPage({ PageHeader, initData, suggestionDraft, setSuggestionDraft, suggestionSending, submitSuggestion }) {
  return (
    <>
      <PageHeader eyebrow="ИДЕИ И РАЗВИТИЕ" title="Предложения по улучшению" subtitle="Помогите сделать Bendor-X удобнее." />
      {!initData ? <TelegramGate/> :
        <section className="suggestions-page">
          <div className="suggestions-intro">
            <span className="suggestions-intro-icon"><Lightbulb size={22}/></span>
            <div><b>Ваше мнение важно для нас</b><p>Напишите, что бы вы хотели улучшить или добавить в Bendor-X для комфортного пользования?</p></div>
          </div>
          <form className="suggestions-form" onSubmit={submitSuggestion}>
            <label htmlFor="improvement-suggestion-text">Ваше предложение</label>
            <textarea id="improvement-suggestion-text" value={suggestionDraft} onChange={(event) => setSuggestionDraft(event.target.value)} maxLength={4000} rows={9} placeholder="Расскажите, какую функцию вы хотели бы видеть, что изменить или как сделать приложение удобнее…" required />
            <button className="primary-button full suggestions-submit" type="submit" disabled={suggestionSending || !suggestionDraft.trim()}>
              {suggestionSending ? <LoaderCircle className="spin" size={16}/> : <Send size={16}/>}
              {suggestionSending ? 'Отправляем…' : 'Отправить предложение'}
            </button>
          </form>
        </section>}
    </>
  );
}
