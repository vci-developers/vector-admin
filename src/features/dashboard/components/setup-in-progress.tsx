import styles from './progress-view.module.css';

/** A Program still being set up: a label over a bar that fills and empties. */
export default function SetupInProgress() {
    return (
        <span className={styles.setupStatus}>
            Setup in progress
            <span className={styles.setupBar} aria-hidden="true">
                <span />
            </span>
        </span>
    );
}
