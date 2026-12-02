/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package com.antiliacode.widgets.demo.account;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

import org.eclipse.jetty.ee11.webapp.WebAppContext;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.openqa.selenium.By;
import org.openqa.selenium.StaleElementReferenceException;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.WebDriverWait;

import com.antiliacode.widgets.demo.SeleniumBrowser;
import com.antiliacode.widgets.demo.frameworks.FrameworkAppsTestCase;

/**
 * The letters a demo asks before it takes files, in Chrome and in Firefox: a file sent without them
 * is refused and brings the visitor to them, wrong letters are told, and once they are right the
 * panel goes away, the file chosen stays and is taken. Runs with {@code -Pselenium}, see
 * {@link SeleniumBrowser}.
 */
@EnabledIfSystemProperty(named = "wicket.selenium", matches = "true")
class UploadGateBrowserTest extends FrameworkAppsTestCase
{
	@Override
	protected void configure(WebAppContext web)
	{
		super.configure(web);
		web.setInitParameter(UploadGate.OPEN_PARAMETER, "false");
	}

	private List<WebElement> gate()
	{
		return driver.findElements(By.cssSelector("[data-upload-gate]"));
	}

	private WebElement refused()
	{
		return driver.findElement(By.cssSelector(".upload-gate__refused"));
	}

	private void answer(String letters)
	{
		WebElement answer = driver.findElement(By.name("captcha:answer"));
		answer.clear();
		answer.sendKeys(letters);
		gate().get(0).findElement(By.cssSelector("button")).click();
	}

	@ParameterizedTest
	@EnumSource(SeleniumBrowser.class)
	void aFileIsTakenOnceTheLettersWereTyped(SeleniumBrowser browser) throws IOException
	{
		// in target: a browser of a snap does not see the /tmp of the JVM
		Path file = Files.createDirectories(Path.of(System.getProperty("basedir", "."), "target",
			"upload-gate-browser-test")).resolve("note.txt").toAbsolutePath();
		Files.writeString(file, "a note");
		this.browser = browser;
		driver = browser.newDriver(1200, 1000);
		wait = new WebDriverWait(driver, Duration.ofSeconds(20), Duration.ofMillis(20));
		wait.ignoring(StaleElementReferenceException.class);
		driver.get("http://localhost:" + localPort + "/upload");
		wait.until(d -> d.findElements(By.cssSelector(".antilia-file-picker")).size() == 4);
		assertTrue(gate().get(0).isDisplayed());
		assertTrue(!refused().isDisplayed());

		driver.findElement(By.cssSelector("input[type=file][name=files]"))
			.sendKeys(file.toString());
		driver.findElement(By.cssSelector("button[name=ajaxSubmit]")).click();
		wait.until(d -> refused().isDisplayed());
		assertEquals(driver.findElement(By.name("captcha:answer")),
			driver.switchTo().activeElement());
		assertEquals(0, driver.findElements(By.cssSelector(".upload-demo__table tbody tr")).size());

		answer("zzzzz");
		wait.until(d -> d.findElements(By.cssSelector("[data-upload-gate] .register__errors"))
			.stream().anyMatch(errors -> errors.getText()
				.contains("The letters are not those of the image. Try the new ones.")));

		answer(CaptchaToken.letters(driver.findElement(By.name("captcha:token"))
			.getDomProperty("value"), Instant.now()).orElseThrow());
		wait.until(d -> gate().isEmpty());

		// what the visitor did in the demo stays
		WebElement summary = driver.findElement(By.cssSelector(".antilia-file-picker-summary"));
		assertTrue(summary.getText().startsWith("note.txt"), summary.getText());
		driver.findElement(By.cssSelector("button[name=ajaxSubmit]")).click();
		wait.until(d -> d.findElements(By.cssSelector(".upload-demo__table tbody tr")).stream()
			.anyMatch(row -> row.getText().startsWith("note.txt")));

		// no letters asked for again
		driver.get("http://localhost:" + localPort + "/upload");
		wait.until(d -> d.findElements(By.cssSelector(".antilia-file-picker")).size() == 4);
		assertEquals(0, gate().size());
	}
}
