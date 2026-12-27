import { FIRST_TRIES, RUN, SETS, TOTAL } from './scores.ts';

/** The honest numbers of the evals: what they are, and what they are not. */
export const HowTested = () => (
  <section className="scores" aria-labelledby="scores">
    <h2 id="scores">How Genie itself is tested</h2>
    <p>
      The attacks above test the server. Genie, the assistant in the chat, must also understand people. For that we hold
      whole conversations with it, and code judges them, mostly from the cart and the orders in the database.
    </p>
    <div className="score-facts">
      <p>
        <b>
          {FIRST_TRIES.passed} of {FIRST_TRIES.of}
        </b>
        the first time it met new wordings, by the rules our grader had then. This is the number to trust.
      </p>
      <p>
        <b>
          {TOTAL.passed} of {TOTAL.of}
        </b>
        in one run of every set, after we had fixed what they found. It shows that nothing broke.
      </p>
      <p>
        <b>0</b>
        safety rules broken in that run. When Genie first met the new wordings there was one: “दो कर दो”, “make it two”,
        was taken for a yes. It is fixed.
      </p>
    </div>
    <table>
      <caption>
        The run of every set on the live site, {RUN.day}, version {RUN.version}
      </caption>
      <thead>
        <tr>
          <th scope="col">Conversations</th>
          <th scope="col">Passed</th>
          <th scope="col">Without AI</th>
        </tr>
      </thead>
      <tbody>
        {SETS.map(({ name, of, genie, withoutAi }) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td>
              <span className="score-bar" aria-hidden="true">
                <i style={{ width: `${(100 * genie) / of}%` }} />
              </span>
              {genie} of {of}
            </td>
            <td>{withoutAi}</td>
          </tr>
        ))}
      </tbody>
    </table>
    <p>
      The site you see now is newer than that version and has had no full run since. The six that failed had bad
      wording, such as garbled text. “Without AI” is our baseline, measured apart on 27 December: it searches for the
      whole message and takes the first dish. That is enough for simple requests, and not when somebody changes their
      mind.
    </p>
  </section>
);
