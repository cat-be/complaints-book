import { useState } from 'react';

export function RulesGuidelines() {
    const [open, setOpen] = useState(false);

    return (
        <details
            open={open}
            onToggle={(e) => setOpen(e.currentTarget.open)}
            className="mb-2.5 rounded-[10px] border border-[#e2e0da] bg-white shadow-[0_1px_2px_#20211f0a] md:mb-4"
        >
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between px-4 py-3 text-[14px] font-medium text-[#20211f] select-none [&::-webkit-details-marker]:hidden">
                <span>Правила подачи и формат обращения</span>
                <span className="text-base leading-none text-[#777972]">
                    {open ? '−' : '＋'}
                </span>
            </summary>

            <div className="border-t border-[#e2e0da] p-4">
                <p className="mb-4 max-w-[900px] text-[14px] leading-[22px] text-[#555751]">
                    КЖиП помогает улучшать жизнь племени Солнца. Пожалуйста,
                    сначала проверьте, что обращение относится к нужной сфере, и
                    изложите его спокойно и по существу.
                </p>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <section className="rounded-[8px] border border-[#e2e0da] bg-[#fcfcfb] px-3.5 py-3">
                        <h3 className="mb-1.5 text-[13px] font-semibold text-[#20211f]">
                            Куда обращаться
                        </h3>
                        <p className="mb-2 text-[12px] leading-[19px] text-[#555751]">
                            Если вопрос касается деятельности отряда, сначала
                            напишите его Воинам света этого отряда. Если
                            связаться с ними не удалось или решение вас не
                            устроило, можно обратиться в КЖиП.
                        </p>
                        <p className="text-[12px] leading-[19px] text-[#555751]">
                            После рассмотрения правительство может передать
                            обращение в нужную сферу или собрать отдельную
                            команду.
                        </p>
                    </section>

                    <section className="rounded-[8px] border border-[#e2e0da] bg-[#fcfcfb] px-3.5 py-3">
                        <h3 className="mb-1.5 text-[13px] font-semibold text-[#20211f]">
                            Сферы обращения
                        </h3>
                        <p className="mb-1.5 text-[12px] leading-[19px] text-[#555751]">
                            <b>Общеплеменное</b> — общие вопросы, устои,
                            должности и повседневная жизнь всего племени.
                        </p>
                        <p className="mb-1.5 text-[12px] leading-[19px] text-[#555751]">
                            <b>Работа отрядов</b> — деятельность, организация и
                            внутренние вопросы отрядов.
                        </p>
                        <p className="mb-1.5 text-[12px] leading-[19px] text-[#555751]">
                            <b>Правительство</b> — всё, что связано с
                            управлением: от Воинов Света до Хранителя Солнца,
                            включая Слышащих.
                        </p>
                        <p className="mb-1.5 text-[12px] leading-[19px] text-[#555751]">
                            <b>Мероприятия</b> — любые ивенты, сборы, игры и
                            события в племени или внутри отрядов.
                        </p>
                        <p className="text-[12px] leading-[19px] text-[#555751]">
                            <b>Прочее</b> — всё, что не подходит под эти сферы.
                        </p>
                    </section>

                    <section className="rounded-[8px] border border-[#e2e0da] bg-[#fcfcfb] px-3.5 py-3">
                        <h3 className="mb-1.5 text-[13px] font-semibold text-[#20211f]">
                            Жалоба
                        </h3>
                        <p className="text-[12px] leading-[19px] text-[#555751]">
                            Опишите конкретную проблему. Если жалоба касается
                            работы блога или игрока, приложите доказательства:
                            например, скриншоты дат обновления блога или
                            оставшихся без ответа сообщений. Без доказательств
                            Хранитель Солнца может не принять жалобу.
                        </p>
                    </section>

                    <section className="rounded-[8px] border border-[#e2e0da] bg-[#fcfcfb] px-3.5 py-3">
                        <h3 className="mb-1.5 text-[13px] font-semibold text-[#20211f]">
                            Предложение
                        </h3>
                        <p className="text-[12px] leading-[19px] text-[#555751]">
                            Проверьте, не предлагал ли кто-то такую идею
                            раньше. Объясните, как её можно реализовать, и
                            укажите возможные плюсы и минусы. Хранитель Солнца
                            может вынести идею на обсуждение или отклонить её.
                        </p>
                    </section>

                    <section className="rounded-[8px] border border-[#e2e0da] bg-[#fcfcfb] px-3.5 py-3">
                        <h3 className="mb-1.5 text-[13px] font-semibold text-[#20211f]">
                            Обратная связь и ОПИ
                        </h3>
                        <p className="mb-2 text-[12px] leading-[19px] text-[#555751]">
                            Разделяйте факт, его последствия для вас и
                            предлагаемое действие. Избегайте оскорблений,
                            перехода на личности, эмоциональных обвинений,
                            необоснованных обобщений и ультиматумов.
                            Рассмотрение может занять время.
                        </p>
                        <p className="text-[12px] leading-[19px] text-[#555751]">
                            В обращениях и комментариях обязательно соблюдайте{' '}
                            <a
                                href="https://catwar.net/about?id=1"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-medium text-[#20211f] underline underline-offset-2"
                            >
                                ОПИ (правила сайта)
                            </a>
                            : запрещены мат (включая завуалированный), травля,
                            провокации, флуд, реклама и темы 18+.
                        </p>
                    </section>

                    <section className="rounded-[8px] border border-[#e2e0da] bg-[#fcfcfb] px-3.5 py-3">
                        <h3 className="mb-1.5 text-[13px] font-semibold text-[#20211f]">
                            Кнопка «Пожаловаться»
                        </h3>
                        <p className="mb-2 text-[12px] leading-[19px] text-[#555751]">
                            Она нужна для быстрых сообщений о нарушениях правил
                            в обращениях и комментариях. О том, кто отправил
                            жалобу, знает только верх — информация строго
                            конфиденциальна.
                        </p>
                        <p className="text-[12px] leading-[19px] text-[#555751]">
                            Не отправляйте жалобы на обычные споры без
                            оскорблений или на сообщения, которые вам просто не
                            нравятся: массовые беспричинные жалобы приведут к
                            ограничению доступа.
                        </p>
                    </section>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#e2e0da] pt-3 md:grid-cols-2">
                    <p className="text-[12px] leading-[19px] text-[#555751]">
                        Обращение можно опубликовать анонимно или указать имя.
                        Если доказательства могут раскрыть вашу личность,
                        передайте их Хранителю Солнца лично. Ответ правительства
                        появится в комментариях и будет помечен как
                        официальный.
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="rounded-[7px] bg-[#f0efeb] p-2.5">
                            <b className="mb-1.5 block text-[12px] font-semibold text-[#20211f]">
                                Жалоба
                            </b>
                            <code className="block font-mono text-[12px] leading-[18px] text-[#555751]">
                                Жалоба: краткая суть
                                <br />
                                Сфера: одно из направлений
                                <br />
                                <br />
                                Факты и полное описание проблемы
                            </code>
                        </div>
                        <div className="rounded-[7px] bg-[#f0efeb] p-2.5">
                            <b className="mb-1.5 block text-[12px] font-semibold text-[#20211f]">
                                Предложение
                            </b>
                            <code className="block font-mono text-[12px] leading-[18px] text-[#555751]">
                                Предложение: краткая суть
                                <br />
                                Сфера: одно из направлений
                                <br />
                                <br />
                                Идея, возможные плюсы и минусы
                            </code>
                        </div>
                    </div>
                </div>
            </div>
        </details>
    );
}
